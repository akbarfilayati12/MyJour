import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ALLOWED_EMAIL, isFirebaseConfigured } from "./firebaseConfig";

export type AuthStatus = "loading" | "signed-out" | "signed-in" | "denied";
export type Mode = "local" | "firebase";

interface AuthValue {
  mode: Mode;
  status: AuthStatus;
  email: string | null;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

type Client = typeof import("./firebaseClient");

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: Mode = isFirebaseConfigured ? "firebase" : "local";
  const [status, setStatus] = useState<AuthStatus>(mode === "local" ? "signed-in" : "loading");
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState<Client | null>(null);

  useEffect(() => {
    if (mode !== "firebase") return;
    let unsub = () => {};
    let cancelled = false;
    import("./firebaseClient")
      .then((c) => {
        if (cancelled) return;
        setClient(c);
        unsub = c.watchUser((user) => {
          if (!user) {
            setEmail(null);
            setStatus("signed-out");
            return;
          }
          const mail = (user.email ?? "").toLowerCase();
          if (!ALLOWED_EMAIL || mail !== ALLOWED_EMAIL || !user.emailVerified) {
            setEmail(mail);
            setStatus("denied");
            void c.signOutFirebase();
            return;
          }
          setEmail(mail);
          setError(null);
          setStatus("signed-in");
        });
      })
      .catch((e: Error) => {
        setError(`Could not load Firebase: ${e.message}`);
        setStatus("signed-out");
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [mode]);

  const signIn = useCallback(async () => {
    if (!client) return;
    setError(null);
    try {
      await client.signInWithGoogle();
    } catch (e) {
      setError((e as Error).message);
    }
  }, [client]);

  const signOut = useCallback(async () => {
    if (client) await client.signOutFirebase();
  }, [client]);

  const value = useMemo(
    () => ({ mode, status, email, error, signIn, signOut }),
    [mode, status, email, error, signIn, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
