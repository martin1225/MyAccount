// Run: cd worker && npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { seal, unseal } from "../src/index.js";

const env = {
  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-secret",
  ALLOWED_ORIGIN: "https://martin1225.github.io",
};
const ORIGIN = "https://martin1225.github.io";

function req(path, body, origin = ORIGIN, method = "POST") {
  return new Request(`https://helper.example${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

function mockGoogle(handler) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const params = Object.fromEntries(new URLSearchParams(init.body));
    calls.push({ url: String(url), params });
    return handler(String(url), params);
  };
  return calls;
}

const ok = (obj) => new Response(JSON.stringify(obj), { status: 200 });

test("seal/unseal round trip, and a different secret can't open it", async () => {
  const s = await seal("1//refresh-token", "secret-a");
  assert.equal(await unseal(s, "secret-a"), "1//refresh-token");
  await assert.rejects(unseal(s, "secret-b"));
  assert.ok(!s.includes("refresh-token"));
});

test("rejects other origins", async () => {
  const res = await worker.fetch(req("/exchange", { code: "x" }, "https://evil.example"), env);
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
});

test("preflight from the app is allowed", async () => {
  const res = await worker.fetch(req("/exchange", null, ORIGIN, "OPTIONS"), env);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("exchange returns a sealed session, never the raw refresh token", async () => {
  const calls = mockGoogle(() =>
    ok({ access_token: "ya29.a", expires_in: 3599, scope: "drive.file", refresh_token: "1//rt" }),
  );
  const res = await worker.fetch(req("/exchange", { code: "4/abc" }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.access_token, "ya29.a");
  assert.ok(data.session);
  assert.ok(!JSON.stringify(data).includes("1//rt"));
  assert.equal(calls[0].params.redirect_uri, "postmessage");
  assert.equal(calls[0].params.client_secret, "test-secret");
});

test("refresh uses the unsealed token", async () => {
  const session = await seal("1//rt", env.GOOGLE_CLIENT_SECRET);
  const calls = mockGoogle(() => ok({ access_token: "ya29.b", expires_in: 3599, scope: "drive.file" }));
  const res = await worker.fetch(req("/refresh", { session }), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).access_token, "ya29.b");
  assert.equal(calls[0].params.refresh_token, "1//rt");
  assert.equal(calls[0].params.grant_type, "refresh_token");
});

test("tampered session is refused without calling Google", async () => {
  const calls = mockGoogle(() => ok({}));
  const res = await worker.fetch(req("/refresh", { session: "v1.AAAA.BBBB" }), env);
  assert.equal(res.status, 401);
  assert.equal(calls.length, 0);
});

test("revoked access at Google means sign in again", async () => {
  const session = await seal("1//rt", env.GOOGLE_CLIENT_SECRET);
  mockGoogle(() => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
  const res = await worker.fetch(req("/refresh", { session }), env);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error, "session_invalid");
});

test("not configured yet", async () => {
  const res = await worker.fetch(req("/exchange", { code: "x" }), { ...env, GOOGLE_CLIENT_SECRET: "" });
  assert.equal(res.status, 500);
});
