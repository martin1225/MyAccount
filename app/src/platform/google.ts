// Google sign-in (ARCHITECTURE §4.2) and an API fetch wrapper with retry.
import { del, get, set } from "idb-keyval";
import { config, SCOPES } from "../config";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

const SESSION_KEY = "google:session";
const PROFILE_KEY = "google:profile";

export interface Profile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

let accessToken = "";
let expiresAt = 0;
let refreshing: Promise<string> | null = null;

export class NeedsSignIn extends Error {
  constructor() {
    super("needs_sign_in");
  }
}

export class ApiError extends Error {
  constructor(public status: number, public body: string) {
    super(`Google API ${status}`);
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("script_failed"));
    document.head.appendChild(s);
  });
}

async function gis() {
  await loadScript("https://accounts.google.com/gsi/client");
  for (let i = 0; i < 50 && !window.google?.accounts?.oauth2; i++) await new Promise((r) => setTimeout(r, 100));
  if (!window.google?.accounts?.oauth2) throw new Error("gis_unavailable");
  return window.google.accounts.oauth2;
}

/** Preload the Google sign-in script so the pop-up opens straight from the tap. */
export function preloadGoogle() {
  if (config.googleClientId) gis().catch(() => undefined);
}

function decodeJwt(token: string): Record<string, string> {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(p))));
  } catch {
    return {};
  }
}

async function helper(path: string, body: object) {
  const res = await fetch(config.authHelperUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "helper_error"), { status: res.status });
  return data;
}

function remember(token: string, expiresIn: number) {
  accessToken = token;
  expiresAt = Date.now() + (Number(expiresIn) || 3600) * 1000;
}

async function fetchProfile(): Promise<Profile> {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new ApiError(res.status, await res.text());
  const p = await res.json();
  return { sub: p.sub, email: p.email, name: p.name || p.email, picture: p.picture };
}

/** Sign in. Must be called from a tap (the browser allows the pop-up then). */
export async function signIn(opts: { forceConsent?: boolean; hint?: string } = {}): Promise<Profile> {
  const oauth2 = await gis();
  if (config.authHelperUrl) {
    const code: string = await new Promise((resolve, reject) => {
      const client = oauth2.initCodeClient({
        client_id: config.googleClientId,
        scope: SCOPES,
        ux_mode: "popup",
        ...(opts.forceConsent ? { prompt: "consent" } : {}),
        ...(opts.hint ? { login_hint: opts.hint } : {}),
        callback: (r: any) => (r.code ? resolve(r.code) : reject(new Error(r.error || "cancelled"))),
        error_callback: (e: any) => reject(new Error(e?.type || "cancelled")),
      });
      client.requestCode();
    });
    const t = await helper("/exchange", { code });
    remember(t.access_token, t.expires_in);
    if (t.session) await set(SESSION_KEY, t.session);
    else if (!opts.forceConsent && !(await get(SESSION_KEY))) {
      // Google gives the long-lasting sign-in only with consent; this happens once.
      return signIn({ forceConsent: true, hint: opts.hint });
    }
    let profile: Profile;
    if (t.id_token) {
      const c = decodeJwt(t.id_token);
      profile = { sub: c.sub, email: c.email, name: c.name || c.email, picture: c.picture };
    } else profile = await fetchProfile();
    await set(PROFILE_KEY, profile);
    return profile;
  }
  // No helper configured: 1-hour sign-in only.
  await tokenPopup(opts.forceConsent ? "consent" : "", opts.hint);
  const profile = await fetchProfile();
  await set(PROFILE_KEY, profile);
  return profile;
}

async function tokenPopup(prompt: string, hint?: string): Promise<void> {
  const oauth2 = await gis();
  await new Promise<void>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: config.googleClientId,
      scope: SCOPES,
      prompt,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r: any) => {
        if (r.access_token) {
          remember(r.access_token, r.expires_in);
          resolve();
        } else reject(new Error(r.error || "cancelled"));
      },
      error_callback: (e: any) => reject(new Error(e?.type || "cancelled")),
    });
    client.requestAccessToken();
  });
}

export async function savedProfile(): Promise<Profile | null> {
  return ((await get(PROFILE_KEY)) as Profile | undefined) || null;
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await get(SESSION_KEY)) || Date.now() < expiresAt;
}

/** A valid access token, renewed through the sign-in helper without any tap. */
export async function getToken(): Promise<string> {
  if (accessToken && Date.now() < expiresAt - 120_000) return accessToken;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const session = (await get(SESSION_KEY)) as string | undefined;
      if (session && config.authHelperUrl) {
        try {
          const t = await helper("/refresh", { session });
          remember(t.access_token, t.expires_in);
          return accessToken;
        } catch (e: any) {
          if (e.status === 401) await del(SESSION_KEY);
          else throw e;
        }
      }
      throw new NeedsSignIn();
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** After "Tap to reconnect": a fresh sign-in from a tap. */
export async function reconnect(): Promise<void> {
  const p = await savedProfile();
  await signIn({ hint: p?.email });
}

export async function signOut(): Promise<void> {
  const session = (await get(SESSION_KEY)) as string | undefined;
  if (session && config.authHelperUrl) await helper("/revoke", { session }).catch(() => undefined);
  else if (accessToken && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(accessToken, () => undefined);
  accessToken = "";
  expiresAt = 0;
  await del(SESSION_KEY);
  await del(PROFILE_KEY);
}

/** Google API call with the user's token, retry on 429 / 5xx and one token renewal on 401. */
export async function gfetch(url: string, init: RequestInit = {}, attempt = 0): Promise<Response> {
  const token = await getToken();
  const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (res.ok) return res;
  if (res.status === 401 && attempt === 0) {
    expiresAt = 0;
    return gfetch(url, init, 1);
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await new Promise((r) => setTimeout(r, 2 ** attempt * 1000 + Math.random() * 500));
    return gfetch(url, init, attempt + 1);
  }
  if (res.status === 401) throw new NeedsSignIn();
  throw new ApiError(res.status, await res.text());
}

export async function gjson<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await gfetch(url, init);
  return res.json();
}

export function jsonBody(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// ---------- Google Picker (staff and accountant open shared files once) ----------

export async function pickFiles(fileIds: string[], title: string): Promise<string[]> {
  await loadScript("https://apis.google.com/js/api.js");
  await new Promise<void>((resolve) => window.gapi.load("picker", { callback: () => resolve() }));
  const token = await getToken();
  const g = window.google;
  return new Promise((resolve, reject) => {
    const view = new g.picker.DocsView(g.picker.ViewId.DOCS).setMode(g.picker.DocsViewMode.LIST).setIncludeFolders(true);
    if (fileIds.length && typeof view.setFileIds === "function") view.setFileIds(fileIds.join(","));
    const picker = new g.picker.PickerBuilder()
      .setTitle(title)
      .addView(view)
      .enableFeature(g.picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token)
      .setDeveloperKey(config.pickerApiKey)
      .setAppId(config.projectNumber)
      .setCallback((data: any) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs.map((d: any) => d.id));
        else if (data.action === g.picker.Action.CANCEL) reject(new Error("cancelled"));
      })
      .build();
    picker.setVisible(true);
  });
}
