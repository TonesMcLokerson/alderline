import { useState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/cmms/bits";
import { useCmms } from "@/lib/cmms/store";

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-9" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#1d313d" />
      <path
        fill="#eef3f6"
        d="M16 6.2 6.6 23.2h4.1l1.6-3.5h7.4l1.6 3.5h4.1L16 6.2zm0 6.9 2.1 4.7h-4.2L16 13.1z"
      />
      <rect x="0" y="28" width="32" height="4" fill="#d4a656" />
    </svg>
  );
}

export function SignInScreen() {
  const signIn = useCmms((s) => s.signIn);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <form
        className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-panel"
        onSubmit={(e) => {
          e.preventDefault();
          setPending(true);
          void signIn(email, password).then((message) => {
            setPending(false);
            setError(message ?? "");
          });
        }}
      >
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <p className="text-lg font-semibold tracking-tight">Alderline</p>
            <p className="text-sm text-muted">River Works</p>
          </div>
        </div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-muted">
          The plant ledger is only available to people the admin has added.
        </p>
        <label className="mt-5 grid gap-1.5 text-sm">
          <span className="font-medium">Email</span>
          <input
            className={controlClass}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="mt-3 grid gap-1.5 text-sm">
          <span className="font-medium">Password</span>
          <input
            className={controlClass}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error ? (
          <p className="mt-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <Button className="mt-5 w-full" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}

export function SetupScreen() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <form
        className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-panel"
        onSubmit={(e) => {
          e.preventDefault();
          setPending(true);
          void (async () => {
            try {
              const { setupAdminOnServer } = await import("@/lib/cmms/auth-api");
              await setupAdminOnServer({ data: { name, email, password } });
              const message = await useCmms.getState().signIn(email, password);
              setError(message ?? "");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not create the admin.");
            } finally {
              setPending(false);
            }
          })();
        }}
      >
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <p className="text-lg font-semibold tracking-tight">Alderline</p>
            <p className="text-sm text-muted">First-time setup</p>
          </div>
        </div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Create the admin</h1>
        <p className="mt-1 text-sm text-muted">
          This screen works only while nobody has an account. After that, the admin adds everyone
          else.
        </p>
        <label className="mt-5 grid gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <input className={controlClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="mt-3 grid gap-1.5 text-sm">
          <span className="font-medium">Email</span>
          <input
            className={controlClass}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="mt-3 grid gap-1.5 text-sm">
          <span className="font-medium">Password</span>
          <input
            className={controlClass}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <p className="mt-1 text-xs text-muted">At least 10 characters.</p>
        {error ? (
          <p className="mt-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <Button className="mt-5 w-full" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create admin and sign in"}
        </Button>
      </form>
    </div>
  );
}
