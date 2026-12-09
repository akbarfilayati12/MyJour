/** The Firebase adapter, with the SDK replaced by recording fakes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const provider = { setCustomParameters: vi.fn() };
  return {
    allowed: "me@example.com",
    provider,
    initializeApp: vi.fn(() => ({ app: true })),
    getAuth: vi.fn(() => ({ auth: true })),
    onAuthStateChanged: vi.fn(() => "unsubscribe-fn"),
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    fbSignOut: vi.fn(),
    initializeFirestore: vi.fn(() => ({ db: true })),
    persistentLocalCache: vi.fn((o: unknown) => ({ cache: o })),
    persistentMultipleTabManager: vi.fn(() => "tabs"),
    collection: vi.fn((_db: unknown, name: string) => ({ col: name })),
    doc: vi.fn((_db: unknown, name: string, id: string) => ({ ref: `${name}/${id}` })),
    onSnapshot: vi.fn(),
    setDoc: vi.fn(async () => {}),
    deleteDoc: vi.fn(async () => {}),
    writeBatch: vi.fn(),
  };
});

vi.mock("./firebaseConfig", () => ({
  firebaseConfig: { apiKey: "k", projectId: "p", appId: "a" },
  get ALLOWED_EMAIL() {
    return m.allowed;
  },
}));
vi.mock("firebase/app", () => ({ initializeApp: m.initializeApp }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: function GoogleAuthProvider() {
    return m.provider;
  },
  getAuth: m.getAuth,
  onAuthStateChanged: m.onAuthStateChanged,
  signInWithPopup: m.signInWithPopup,
  signInWithRedirect: m.signInWithRedirect,
  signOut: m.fbSignOut,
}));
vi.mock("firebase/firestore", () => ({
  collection: m.collection,
  deleteDoc: m.deleteDoc,
  doc: m.doc,
  initializeFirestore: m.initializeFirestore,
  onSnapshot: m.onSnapshot,
  persistentLocalCache: m.persistentLocalCache,
  persistentMultipleTabManager: m.persistentMultipleTabManager,
  setDoc: m.setDoc,
  writeBatch: m.writeBatch,
}));

import { createFirebaseRepo, signInWithGoogle, signOutFirebase, watchUser } from "./firebaseClient";

// Module-level setup ran at import; snapshot it before any per-test reset.
const initCalls = { app: [...m.initializeApp.mock.calls], firestore: [...m.initializeFirestore.mock.calls] };

beforeEach(() => {
  m.allowed = "me@example.com";
  for (const fn of [m.signInWithPopup, m.signInWithRedirect, m.fbSignOut, m.onSnapshot, m.setDoc, m.deleteDoc, m.writeBatch, m.provider.setCustomParameters, m.onAuthStateChanged]) fn.mockClear();
  m.signInWithPopup.mockResolvedValue(undefined);
  m.signInWithRedirect.mockResolvedValue(undefined);
});

const authError = (code?: string) => Object.assign(new Error(code ?? "boom"), code ? { code } : {});

describe("start-up", () => {
  it("initialises the app with the config and an offline persistent cache shared across tabs", () => {
    expect(initCalls.app).toEqual([[{ apiKey: "k", projectId: "p", appId: "a" }]]);
    expect(initCalls.firestore).toEqual([[{ app: true }, { localCache: { cache: { tabManager: "tabs" } } }]]);
  });
});

describe("auth", () => {
  it("watchUser forwards the callback and returns Firebase's unsubscribe", () => {
    const cb = vi.fn();
    expect(watchUser(cb)).toBe("unsubscribe-fn");
    expect(m.onAuthStateChanged).toHaveBeenCalledWith({ auth: true }, cb);
  });

  it("signs in with a Google popup that hints the allowed account", async () => {
    await signInWithGoogle();
    expect(m.provider.setCustomParameters).toHaveBeenCalledWith({ prompt: "select_account", login_hint: "me@example.com" });
    expect(m.signInWithPopup).toHaveBeenCalledWith({ auth: true }, m.provider);
    expect(m.signInWithRedirect).not.toHaveBeenCalled();
  });

  it("sends no login hint when no account is configured", async () => {
    m.allowed = "";
    await signInWithGoogle();
    expect(m.provider.setCustomParameters).toHaveBeenCalledWith({ prompt: "select_account" });
  });

  it.each(["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"])("falls back to a full-page redirect on %s", async (code) => {
    m.signInWithPopup.mockRejectedValueOnce(authError(code));
    await signInWithGoogle();
    expect(m.signInWithRedirect).toHaveBeenCalledWith({ auth: true }, m.provider);
  });

  it.each(["auth/popup-closed-by-user", "auth/cancelled-popup-request"])("quietly ignores %s (the user changed their mind)", async (code) => {
    m.signInWithPopup.mockRejectedValueOnce(authError(code));
    await expect(signInWithGoogle()).resolves.toBeUndefined();
    expect(m.signInWithRedirect).not.toHaveBeenCalled();
  });

  it.each(["auth/network-request-failed", undefined])("re-throws other errors (%s)", async (code) => {
    const err = authError(code);
    m.signInWithPopup.mockRejectedValueOnce(err);
    await expect(signInWithGoogle()).rejects.toBe(err);
    expect(m.signInWithRedirect).not.toHaveBeenCalled();
  });

  it("signs out of Firebase", async () => {
    await signOutFirebase();
    expect(m.fbSignOut).toHaveBeenCalledWith({ auth: true });
  });
});

describe("repository", () => {
  const repo = createFirebaseRepo();

  it("subscribes to a collection and maps documents to plain records", () => {
    const unsub = vi.fn();
    m.onSnapshot.mockImplementation((_ref: unknown, ok: (s: unknown) => void) => {
      ok({ docs: [{ data: () => ({ id: "a" }) }, { data: () => ({ id: "b" }) }] });
      return unsub;
    });
    const onData = vi.fn();
    const stop = repo.subscribe("finance", onData, vi.fn());
    expect(m.collection).toHaveBeenCalledWith({ db: true }, "finance");
    expect(onData).toHaveBeenCalledWith([{ id: "a" }, { id: "b" }]);
    expect(stop).toBe(unsub);
  });

  it("passes snapshot errors to the error callback", () => {
    m.onSnapshot.mockImplementation((_ref: unknown, _ok: unknown, err: (e: Error) => void) => {
      err(new Error("permission-denied"));
      return () => {};
    });
    const onError = vi.fn();
    repo.subscribe("task", vi.fn(), onError);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "permission-denied" }));
  });

  it("writes one document by id", async () => {
    const entity = { id: "x1", title: "t" } as never;
    await repo.put("task", entity);
    expect(m.doc).toHaveBeenCalledWith({ db: true }, "task", "x1");
    expect(m.setDoc).toHaveBeenCalledWith({ ref: "task/x1" }, entity);
  });

  it("deletes one document by id", async () => {
    await repo.remove("book", "b9");
    expect(m.deleteDoc).toHaveBeenCalledWith({ ref: "book/b9" });
  });

  it("imports in batches of at most 400 writes (Firestore allows 500)", async () => {
    const batches: { set: ReturnType<typeof vi.fn>; commit: ReturnType<typeof vi.fn> }[] = [];
    m.writeBatch.mockImplementation(() => {
      const b = { set: vi.fn(), commit: vi.fn(async () => {}) };
      batches.push(b);
      return b;
    });
    const rows = Array.from({ length: 850 }, (_, i) => ({ id: `r${i}` })) as never[];
    await repo.putMany("finance", rows);
    expect(batches.map((b) => b.set.mock.calls.length)).toEqual([400, 400, 50]);
    expect(batches.every((b) => b.commit.mock.calls.length === 1)).toBe(true);
    expect(batches[1].set.mock.calls[0][0]).toEqual({ ref: "finance/r400" });
  });

  it("an empty import opens no batch", async () => {
    await repo.putMany("finance", []);
    expect(m.writeBatch).not.toHaveBeenCalled();
  });

  it("stops at the first failing batch", async () => {
    let n = 0;
    m.writeBatch.mockImplementation(() => ({
      set: vi.fn(),
      commit: vi.fn(async () => {
        if (++n === 2) throw new Error("quota exceeded");
      }),
    }));
    const rows = Array.from({ length: 850 }, (_, i) => ({ id: `r${i}` })) as never[];
    await expect(repo.putMany("finance", rows)).rejects.toThrow("quota exceeded");
    expect(m.writeBatch).toHaveBeenCalledTimes(2);
  });

  it("deliberately offers no 'erase everything' for the cloud copy", () => {
    expect("clearAll" in repo).toBe(false);
  });
});
