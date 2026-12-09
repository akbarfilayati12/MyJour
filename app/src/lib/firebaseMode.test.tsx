/** AuthProvider and DataProvider in Firebase mode, with the Firebase client replaced by a fake. */
import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth";
import type { Repo } from "./repo";
import { DataProvider, useData } from "./store";

const h = vi.hoisted(() => ({
  cfg: { allowed: "me@example.com" },
  client: {
    cb: null as null | ((u: unknown) => void),
    unsub: vi.fn(),
    watchUser: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOutFirebase: vi.fn(),
    createFirebaseRepo: vi.fn(),
  },
}));
vi.mock("./firebaseConfig", () => ({
  isFirebaseConfigured: true,
  firebaseConfig: {},
  get ALLOWED_EMAIL() {
    return h.cfg.allowed;
  },
}));
vi.mock("./firebaseClient", () => h.client);

let auth!: ReturnType<typeof useAuth>;
let store!: ReturnType<typeof useData>;
function Probe() {
  auth = useAuth();
  store = useData();
  return null;
}
function AuthOnly() {
  auth = useAuth();
  return null;
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const user = (email: string, emailVerified = true) => ({ email, emailVerified });
const signInAs = (u: unknown) => act(async () => h.client.cb!(u));

beforeEach(() => {
  h.cfg.allowed = "me@example.com";
  h.client.cb = null;
  h.client.unsub.mockReset();
  h.client.watchUser.mockReset().mockImplementation((cb: (u: unknown) => void) => {
    h.client.cb = cb;
    return h.client.unsub;
  });
  h.client.signInWithGoogle.mockReset().mockResolvedValue(undefined);
  h.client.signOutFirebase.mockReset().mockResolvedValue(undefined);
  h.client.createFirebaseRepo.mockReset();
});

async function mountAuth() {
  const view = render(<AuthProvider><AuthOnly /></AuthProvider>);
  await flush();
  return view;
}

describe("AuthProvider in Firebase mode", () => {
  it("starts in the loading state, in firebase mode", async () => {
    render(<AuthProvider><AuthOnly /></AuthProvider>);
    expect(auth).toMatchObject({ mode: "firebase", status: "loading", email: null });
    await flush();
    expect(auth.status).toBe("loading"); // still waiting for Firebase's first answer
  });

  it("signs out when Firebase reports no user", async () => {
    await mountAuth();
    await signInAs(null);
    expect(auth).toMatchObject({ status: "signed-out", email: null });
  });

  it("accepts the allowed, verified account (case-insensitive) and clears old errors", async () => {
    await mountAuth();
    h.client.signInWithGoogle.mockRejectedValueOnce(new Error("popup failed"));
    await act(async () => auth.signIn());
    expect(auth.error).toBe("popup failed");
    await signInAs(user("Me@Example.COM"));
    expect(auth).toMatchObject({ status: "signed-in", email: "me@example.com", error: null });
    expect(h.client.signOutFirebase).not.toHaveBeenCalled();
  });

  it("refuses any other account and signs it straight out", async () => {
    await mountAuth();
    await signInAs(user("stranger@example.com"));
    expect(auth).toMatchObject({ status: "denied", email: "stranger@example.com" });
    expect(h.client.signOutFirebase).toHaveBeenCalledOnce();
  });

  it("refuses the right address when its email is not verified", async () => {
    await mountAuth();
    await signInAs(user("me@example.com", false));
    expect(auth.status).toBe("denied");
    expect(h.client.signOutFirebase).toHaveBeenCalled();
  });

  it("fails closed when no allowed email is configured", async () => {
    h.cfg.allowed = "";
    await mountAuth();
    await signInAs(user("me@example.com"));
    expect(auth.status).toBe("denied");
  });

  it("treats a user without an email as denied", async () => {
    await mountAuth();
    await signInAs({ email: null, emailVerified: true });
    expect(auth).toMatchObject({ status: "denied", email: "" });
  });

  it("signIn asks Firebase to sign in and reports a failure", async () => {
    await mountAuth();
    await act(async () => auth.signIn());
    expect(h.client.signInWithGoogle).toHaveBeenCalledOnce();
    expect(auth.error).toBeNull();
    h.client.signInWithGoogle.mockRejectedValueOnce(new Error("network down"));
    await act(async () => auth.signIn());
    expect(auth.error).toBe("network down");
  });

  it("signOut asks Firebase to sign out", async () => {
    await mountAuth();
    await act(async () => auth.signOut());
    expect(h.client.signOutFirebase).toHaveBeenCalledOnce();
  });

  it("signIn and signOut do nothing before the Firebase client has loaded", async () => {
    render(<AuthProvider><AuthOnly /></AuthProvider>);
    await act(async () => {
      await auth.signIn();
      await auth.signOut();
    });
    expect(h.client.signInWithGoogle).not.toHaveBeenCalled();
    expect(h.client.signOutFirebase).not.toHaveBeenCalled();
    await flush();
  });

  it("reports a Firebase that cannot start, and falls back to signed-out", async () => {
    h.client.watchUser.mockImplementation(() => {
      throw new Error("blocked by browser");
    });
    await mountAuth();
    expect(auth).toMatchObject({ status: "signed-out", error: "Could not load Firebase: blocked by browser" });
  });

  it("stops listening when unmounted", async () => {
    const { unmount } = await mountAuth();
    unmount();
    expect(h.client.unsub).toHaveBeenCalledOnce();
  });

  it("never starts listening if unmounted before the client finished loading", async () => {
    const { unmount } = render(<AuthProvider><AuthOnly /></AuthProvider>);
    unmount();
    await new Promise((r) => setTimeout(r, 20));
    expect(h.client.watchUser).not.toHaveBeenCalled();
  });
});

describe("DataProvider in Firebase mode", () => {
  const fakeRepo = (over: Partial<Repo> = {}): Repo => ({
    subscribe: (_name, onData) => {
      onData([]);
      return () => {};
    },
    put: vi.fn(async () => {}),
    putMany: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    ...over,
  });
  const mount = () => render(<AuthProvider><DataProvider><Probe /></DataProvider></AuthProvider>);

  it("stays empty and not ready until the allowed user is signed in", async () => {
    h.client.createFirebaseRepo.mockReturnValue(fakeRepo());
    mount();
    await flush();
    await signInAs(null);
    expect(store.ready).toBe(false);
    expect(h.client.createFirebaseRepo).not.toHaveBeenCalled();
    await signInAs(user("stranger@example.com"));
    expect(h.client.createFirebaseRepo).not.toHaveBeenCalled();
  });

  it("opens the Firebase repository after sign-in and becomes ready", async () => {
    h.client.createFirebaseRepo.mockReturnValue(fakeRepo());
    mount();
    await flush();
    await signInAs(user("me@example.com"));
    await flush();
    expect(h.client.createFirebaseRepo).toHaveBeenCalledOnce();
    expect(store.ready).toBe(true);
    expect(store.clearAll).toBeNull(); // wiping the cloud copy is deliberately not offered
  });

  it("saves through the remote repository", async () => {
    const repo = fakeRepo();
    h.client.createFirebaseRepo.mockReturnValue(repo);
    mount();
    await flush();
    await signInAs(user("me@example.com"));
    await flush();
    await act(async () => {
      await store.save("task", null, { title: "t", due: "", status: "todo", priority: "low", note: "" });
    });
    expect(repo.put).toHaveBeenCalledWith("task", expect.objectContaining({ title: "t" }));
  });

  it("surfaces a subscription error (e.g. security rules rejecting the read)", async () => {
    h.client.createFirebaseRepo.mockReturnValue(
      fakeRepo({
        subscribe: (_n, _d, onError) => {
          onError(new Error("Missing or insufficient permissions"));
          return () => {};
        },
      }),
    );
    mount();
    await flush();
    await signInAs(user("me@example.com"));
    await flush();
    expect(store.error).toBe("Missing or insufficient permissions");
    expect(store.ready).toBe(false);
  });

  it("drops all data when the user signs out", async () => {
    h.client.createFirebaseRepo.mockReturnValue(
      fakeRepo({
        subscribe: (name, onData) => {
          onData(name === "task" ? ([{ id: "x" }] as never[]) : []);
          return () => {};
        },
      }),
    );
    mount();
    await flush();
    await signInAs(user("me@example.com"));
    await flush();
    expect(store.data.task).toHaveLength(1);
    await signInAs(null);
    expect(store.data.task).toHaveLength(0);
    expect(store.ready).toBe(false);
  });

  it("does not open the repository if the provider unmounts first", async () => {
    h.client.createFirebaseRepo.mockReturnValue(fakeRepo());
    const { unmount } = mount();
    await flush();
    // A synchronous act: the dynamic import is still pending when we unmount.
    act(() => {
      h.client.cb!(user("me@example.com"));
    });
    unmount();
    await new Promise((r) => setTimeout(r, 20));
    expect(h.client.createFirebaseRepo).not.toHaveBeenCalled();
  });
});
