import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function load(env: Record<string, string | undefined> = {}) {
  vi.resetModules();
  for (const k of ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID", "VITE_ALLOWED_EMAIL"]) {
    vi.stubEnv(k, env[k] ?? "");
  }
  return import("./firebaseConfig");
}

const full = { VITE_FIREBASE_API_KEY: "k", VITE_FIREBASE_PROJECT_ID: "p", VITE_FIREBASE_APP_ID: "a" };

describe("firebaseConfig", () => {
  it("is in local mode when nothing is configured", async () => {
    const c = await load();
    expect(c.isFirebaseConfigured).toBe(false);
    expect(c.ALLOWED_EMAIL).toBe("");
  });

  it("switches to Firebase mode only when key, project and app id are all present", async () => {
    expect((await load(full)).isFirebaseConfigured).toBe(true);
    for (const missing of Object.keys(full)) {
      const partial = { ...full, [missing]: undefined };
      expect((await load(partial)).isFirebaseConfigured, `without ${missing}`).toBe(false);
    }
  });

  it("does not need an auth domain to be considered configured", async () => {
    const c = await load({ ...full, VITE_FIREBASE_AUTH_DOMAIN: "x.firebaseapp.com" });
    expect(c.firebaseConfig).toMatchObject({ apiKey: "k", projectId: "p", appId: "a", authDomain: "x.firebaseapp.com" });
  });

  it("normalises the allowed email: trimmed and lower-cased", async () => {
    expect((await load({ VITE_ALLOWED_EMAIL: "  Me@Example.COM " })).ALLOWED_EMAIL).toBe("me@example.com");
  });

  it("a blank allowed email stays blank, which the app treats as 'nobody'", async () => {
    expect((await load({ ...full, VITE_ALLOWED_EMAIL: "   " })).ALLOWED_EMAIL).toBe("");
  });
});
