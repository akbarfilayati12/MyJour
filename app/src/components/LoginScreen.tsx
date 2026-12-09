import { useAuth } from "../lib/auth";

export function LoginScreen() {
  const { status, error, email, signIn } = useAuth();
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-sm space-y-5 p-8 text-center">
        <div aria-hidden className="mx-auto grid size-16 place-items-center rounded-full border border-line-strong bg-gradient-to-br from-accent/30 to-white/5 text-2xl font-bold text-accent">
          MJ
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-fg">MyJour</h1>
        <p className="text-sm text-fg-soft">Your personal journal. Sign in with your Google account to continue.</p>
        {status === "denied" && (
          <p role="alert" className="rounded-2xl bg-neg/10 p-3 text-sm text-neg">
            {email ? `${email} is not allowed to use this app.` : "This account is not allowed to use this app."}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-neg/10 p-3 text-sm text-neg">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary w-full" onClick={() => signIn()}>
          Sign in with Google
        </button>
      </div>
    </main>
  );
}
