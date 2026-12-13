// MyAccount sign-in helper (Cloudflare Worker).
//
// Why this exists: a browser-only app gets a Google login that lasts 1 hour and
// can't renew itself. Google hands out the long-lasting "refresh token" only to
// someone holding the app's client secret, which can't live in a public web app.
// This Worker holds the secret and does exactly three things:
//   POST /exchange  { code }    -> { access_token, expires_in, scope, session }
//   POST /refresh   { session } -> { access_token, expires_in, scope }
//   POST /revoke    { session } -> { ok: true }
//
// It stores nothing and never sees business data. The refresh token goes back to
// the phone sealed (AES-GCM) with a key derived from the client secret, so the
// phone never holds a usable raw refresh token. Rotating the client secret signs
// everyone out.
//
// Settings (Cloudflare):
//   vars:    GOOGLE_CLIENT_ID, ALLOWED_ORIGIN (comma-separated)
//   secrets: GOOGLE_CLIENT_SECRET

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const MAX_BODY_BYTES = 8 * 1024;
const SESSION_VERSION = "v1";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = allowedOrigins(env);
    const cors = allowed.includes(origin) ? corsHeaders(origin) : null;

    if (request.method === "OPTIONS") {
      return cors ? new Response(null, { status: 204, headers: cors }) : new Response(null, { status: 403 });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, configured: isConfigured(env) }, 200, cors);
    }
    if (!cors) return json({ error: "origin_not_allowed" }, 403);
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);
    if (!isConfigured(env)) return json({ error: "helper_not_configured" }, 500, cors);

    let body;
    try {
      body = await readJson(request);
    } catch {
      return json({ error: "bad_request" }, 400, cors);
    }

    try {
      switch (url.pathname) {
        case "/exchange":
          return await exchange(body, env, cors);
        case "/refresh":
          return await refresh(body, env, cors);
        case "/revoke":
          return await revoke(body, env, cors);
        default:
          return json({ error: "not_found" }, 404, cors);
      }
    } catch (err) {
      // Never echo tokens or Google's raw response back.
      return json({ error: "helper_error" }, 502, cors);
    }
  },
};

async function exchange(body, env, cors) {
  if (typeof body.code !== "string" || body.code.length === 0 || body.code.length > 2048) {
    return json({ error: "bad_request" }, 400, cors);
  }
  const g = await googleToken(env, {
    grant_type: "authorization_code",
    code: body.code,
    // Google Identity Services popup "code" flow uses this special redirect value.
    redirect_uri: "postmessage",
  });
  if (!g.ok) return json({ error: g.error }, g.status, cors);
  const t = g.data;
  const result = { access_token: t.access_token, expires_in: t.expires_in, scope: t.scope };
  if (t.id_token) result.id_token = t.id_token;
  if (t.refresh_token) result.session = await seal(t.refresh_token, env.GOOGLE_CLIENT_SECRET);
  return json(result, 200, cors);
}

async function refresh(body, env, cors) {
  const refreshToken = await unsealOrNull(body.session, env);
  if (!refreshToken) return json({ error: "session_invalid" }, 401, cors);
  const g = await googleToken(env, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (!g.ok) return json({ error: g.error }, g.status, cors);
  const t = g.data;
  return json({ access_token: t.access_token, expires_in: t.expires_in, scope: t.scope }, 200, cors);
}

async function revoke(body, env, cors) {
  const refreshToken = await unsealOrNull(body.session, env);
  if (refreshToken) {
    await fetch(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refreshToken }),
    });
  }
  return json({ ok: true }, 200, cors);
}

async function googleToken(env, params) {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      ...params,
    }),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* ignore */
  }
  if (res.ok && data.access_token) return { ok: true, data };
  // invalid_grant = the user removed access, or the session expired: sign in again.
  if (data.error === "invalid_grant") return { ok: false, status: 401, error: "session_invalid" };
  return { ok: false, status: 502, error: "google_error" };
}

// ---------- sealing ----------

const enc = new TextEncoder();
const dec = new TextDecoder();

async function sealingKey(secret) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("myaccount-session"), info: enc.encode(SESSION_VERSION) },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(plain, secret) {
  const key = await sealingKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(SESSION_VERSION) },
    key,
    enc.encode(plain),
  );
  return `${SESSION_VERSION}.${b64url(iv)}.${b64url(new Uint8Array(ct))}`;
}

export async function unseal(session, secret) {
  const [ver, ivPart, ctPart, extra] = String(session).split(".");
  if (ver !== SESSION_VERSION || !ivPart || !ctPart || extra !== undefined) throw new Error("bad session");
  const key = await sealingKey(secret);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64url(ivPart), additionalData: enc.encode(SESSION_VERSION) },
    key,
    unb64url(ctPart),
  );
  return dec.decode(pt);
}

async function unsealOrNull(session, env) {
  if (typeof session !== "string" || session.length > 4096) return null;
  try {
    return await unseal(session, env.GOOGLE_CLIENT_SECRET);
  } catch {
    return null;
  }
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

// ---------- helpers ----------

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error("too large");
  const v = JSON.parse(text);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
  return v;
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...(cors || {}) },
  });
}
