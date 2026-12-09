import { useAuth } from "../lib/auth";

export function LoginScreen() {
  const { status, error, email, signIn } = useAuth();
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-sm space-y-4 p-6 text-center">
        <div className="text-4xl" aria-hidden>
          📓
        </div>
        <h1 className="text-2xl font-bold text-slate-900">MyJour</h1>
        <p className="text-sm text-slate-600">Your personal journal. Sign in with your Google account to continue.</p>
        {status === "denied" && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {email ? `${email} is not allowed to use this app.` : "This account is not allowed to use this app."}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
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
