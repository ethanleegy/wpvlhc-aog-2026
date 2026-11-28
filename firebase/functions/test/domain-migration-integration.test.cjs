const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { createApp } = require("../src/app");
const { loadConfig } = require("../src/config");

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith("demo-"))
  throw new Error("Domain migration tests require a demo project and Firestore emulator.");

const current = "https://wpvlhc-christmas-social-2026.ivory-gy.com";
const legacy = "https://wpvlhc-gala-2026.ivory-gy.com";
const adminOrigins = ["https://wpvlhc-aog-2026.web.app", "https://wpvlhc-aog-2026.firebaseapp.com"];
const env = {
  ADMIN_USERNAME: "testadmin", ADMIN_PASSWORD_HASH: bcrypt.hashSync("domain-test-only", 4), ADMIN_JWT_SECRET: "domain-jwt-test-only-".repeat(4),
  PUBLIC_SITE_URL: `${current}/`, ALLOWED_ORIGINS: [current, legacy, ...adminOrigins].join(","),
  GALLERY_ENABLED: "true", GALLERY_FREE_PLAN_VERIFIED: "true", GALLERY_WORKER_URL: "https://worker.example",
  GALLERY_BILLING_START: new Date(Date.now() - 1000).toISOString(), GALLERY_BILLING_END: new Date(Date.now() + 86400000).toISOString(),
  GALLERY_TICKET_SECRET: "domain-ticket-test-only-".repeat(3), GALLERY_INTERNAL_SECRET: "domain-internal-test-only-".repeat(3),
  GALLERY_CLAIM_SECRET: "domain-claim-test-only-".repeat(3), GALLERY_TURNSTILE_SECRET: "domain-turnstile-test-only", GALLERY_TURNSTILE_SITE_KEY: "test-public-key",
  GALLERY_TURNSTILE_HOSTNAMES: [new URL(current).hostname, new URL(legacy).hostname].join(","),
};
let firebaseApp, db, app;
before(async () => {
  firebaseApp = initializeApp({ projectId: `${process.env.GCLOUD_PROJECT}-domains` }, "domain-migration-integration");
  db = getFirestore(firebaseApp);
  const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${firebaseApp.options.projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.status, 200);
  await db.collection("Churches").doc("wpvlhc-aog").set({ name: "WPVLHC AOG", active: true });
  for (const id of ["new-domain-food", "legacy-domain-food"])
    await db.collection("FoodItems").doc(id).set({ name: id, unit: "gallon", description: "One gallon", active: true, claimedBy: null, hasContributions: false });
  app = createApp({ getDb: () => db, getConfig: () => loadConfig(env), logger: { error() {} } });
});
after(async () => { await db?.terminate(); if (firebaseApp) await deleteApp(firebaseApp); });

test("both public origins can register guests, select food, and reuse existing invitation endpoints", async () => {
  for (const [index, origin] of [current, legacy].entries()) {
    const body = { requestId: randomUUID(), name: `Domain guest ${index}`, plusOne: true, plusOneName: "Companion", items: [{ foodItemId: index ? "legacy-domain-food" : "new-domain-food", quantity: 1 }] };
    const result = await request(app).post("/v1/registrations").set("Origin", origin).send(body).expect(201);
    assert.equal(result.headers["access-control-allow-origin"], origin);
    assert.equal(result.body.plusOneName, "Companion");
    assert.equal(result.body.rsvp, "yes");
    const other = origin === current ? legacy : current;
    const replay = await request(app).post("/v1/registrations").set("Origin", other).send(body).expect(200);
    assert.equal(replay.body.token, result.body.token);
    const status = await request(app).get(`/v1/token/${result.body.token}/status`).set("Origin", other).expect(200);
    assert.equal(status.body.valid, true);
    await request(app).get(`/v1/token/${result.body.token}`).set("Origin", origin).expect(200);
    await request(app).post(`/v1/token/${result.body.token}/reply`).set("Origin", other).send({ rsvp: "yes", plusOne: true, plusOneName: "Companion", items: body.items }).expect(200);
  }
});

test("public and admin preflights allow only exact HTTPS origins and retain authentication", async () => {
  for (const origin of [current, legacy, ...adminOrigins]) {
    for (const [path, method] of [["/v1/registrations", "POST"], ["/v1/gallery/sessions", "POST"], ["/v1/gallery/uploads", "POST"], ["/v1/admin/gallery/photos/" + "a".repeat(32), "DELETE"]]) {
      const response = await request(app).options(path).set("Origin", origin).set("Access-Control-Request-Method", method).set("Access-Control-Request-Headers", "content-type,x-admin-request").expect(204);
      assert.equal(response.headers["access-control-allow-origin"], origin);
      assert.equal(response.headers["access-control-allow-credentials"], "true");
      assert.ok(response.headers["vary"].includes("Origin"));
    }
    await request(app).get("/v1/admin/session").set("Origin", origin).expect(401);
  }
  for (const origin of [current.replace("https:", "http:"), legacy.replace("https:", "http:"), `${current}.evil.example`, "https://sub.wpvlhc-christmas-social-2026.ivory-gy.com", "https://untrusted.invalid", "null"]) {
    const response = await request(app).get("/v1/food-items").set("Origin", origin).expect(403);
    assert.equal(response.body.error.code, "ORIGIN_NOT_ALLOWED");
    assert.equal(response.headers["access-control-allow-origin"], undefined);
    await request(app).options("/v1/registrations").set("Origin", origin).set("Access-Control-Request-Method", "POST").expect(403);
  }
});

test("admin-generated invitation and gallery links use the new domain without changing saved guest codes", async () => {
  const login = await request(app).post("/v1/admin/login").set("Origin", adminOrigins[0]).set("X-Admin-Request", "true").send({ username: env.ADMIN_USERNAME, password: "domain-test-only" }).expect(200);
  const cookie = login.headers["set-cookie"][0].split(";")[0];
  assert.match(login.headers["set-cookie"][0], /HttpOnly.*Secure.*SameSite=Strict/);
  const guest = (await db.collection("InvitedGuests").limit(1).get()).docs[0];
  const detail = await request(app).get(`/v1/admin/guests/${guest.id}`).set("Origin", adminOrigins[0]).set("Cookie", cookie).expect(200);
  assert.equal(detail.body.uniqueUrl, `${current}/?token=${guest.id}`);
  assert.equal(detail.body.token, guest.id);
  const settings = await request(app).get("/v1/admin/gallery/settings").set("Origin", adminOrigins[0]).set("Cookie", cookie).expect(200);
  assert.equal(settings.body.uploadUrl, `${current}/gallery/upload/`);
});

test("production photo verification accepts either configured hostname and rejects other hosts, actions, and failed challenges", async () => {
  const originalFetch = global.fetch;
  let result;
  global.fetch = async (url, options) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(options.body.get("secret"), env.GALLERY_TURNSTILE_SECRET);
    return Response.json(result);
  };
  try {
    for (const origin of [current, legacy]) {
      result = { success: true, hostname: new URL(origin).hostname, action: "gallery-upload" };
      const response = await request(app).post("/v1/gallery/sessions").set("Origin", origin).send({ turnstileToken: "domain-test-challenge" }).expect(201);
      assert.ok(response.body.sessionToken);
      assert.equal(response.headers["access-control-allow-origin"], origin);
    }
    const before = (await db.collection("GallerySessions").get()).size;
    for (const invalid of [
      { success: true, hostname: "untrusted.invalid", action: "gallery-upload" },
      { success: true, hostname: `${new URL(current).hostname}.evil.example`, action: "gallery-upload" },
      { success: true, hostname: new URL(adminOrigins[0]).hostname, action: "gallery-upload" },
      { success: true, hostname: new URL(current).hostname, action: "other-action" },
      { success: false, hostname: new URL(legacy).hostname, action: "gallery-upload" },
    ]) {
      result = invalid;
      const response = await request(app).post("/v1/gallery/sessions").set("Origin", current).send({ turnstileToken: "domain-test-challenge" }).expect(403);
      assert.equal(response.body.error.code, "VERIFICATION_REQUIRED");
    }
    assert.equal((await db.collection("GallerySessions").get()).size, before);
  } finally { global.fetch = originalFetch; }
});
