import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { fetchRegistrationInfo } from "../api";
import { useAuth } from "../context/AuthContext";
import type { RegistrationMode } from "../types/api";

export function LoginView() {
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [registrationMode, setRegistrationMode] = useState<RegistrationMode>("disabled");
  const [username, setUsername] = useState("dev");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const signupAvailable = registrationMode === "open" || registrationMode === "invite";

  useEffect(() => {
    void fetchRegistrationInfo()
      .then((info) => setRegistrationMode(info.mode))
      .catch(() => setRegistrationMode("disabled"));
  }, []);

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        await register({
          username: username.trim(),
          email: email.trim(),
          password,
          invite_token:
            registrationMode === "invite" && inviteToken.trim()
              ? inviteToken.trim()
              : undefined,
        });
      } else {
        await login(username.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col justify-center px-6">
      <h2 className="font-display mb-6 text-center text-3xl text-text">
        {mode === "signup" ? "Create account" : "Sign in"}
      </h2>
      {signupAvailable && (
        <div className="mb-4 flex rounded-lg border border-border p-1 text-sm">
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-1.5 ${
              mode === "signin" ? "bg-surface text-text" : "text-text-muted"
            }`}
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-1.5 ${
              mode === "signup" ? "bg-surface text-text" : "text-text-muted"
            }`}
            onClick={() => {
              setMode("signup");
              setUsername("");
              setError(null);
            }}
          >
            Create account
          </button>
        </div>
      )}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-lg border border-border bg-surface p-6"
      >
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-text">Username</span>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete={mode === "signup" ? "username" : "username"}
            required
            className="w-full rounded border border-border bg-bg px-3 py-2 text-text"
          />
        </label>
        {mode === "signup" && (
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-text">Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              className="w-full rounded border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-text">Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            minLength={mode === "signup" ? 8 : 1}
            className="w-full rounded border border-border bg-bg px-3 py-2 text-text"
          />
        </label>
        {mode === "signup" && registrationMode === "invite" && (
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-text">Invite token</span>
            <input
              type="password"
              value={inviteToken}
              onChange={(event) => setInviteToken(event.target.value)}
              autoComplete="off"
              required
              className="w-full rounded border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
        )}
        {error && (
          <p className="rounded bg-danger-muted px-3 py-2 text-sm text-danger">{error}</p>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded bg-today px-4 py-2 text-sm font-medium text-bg hover:brightness-110 disabled:opacity-50"
        >
          {isSubmitting
            ? mode === "signup"
              ? "Creating account…"
              : "Signing in…"
            : mode === "signup"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>
      {mode === "signin" && import.meta.env.DEV && (
        <p className="mt-4 text-center text-xs text-text-muted">
          Dev account: <code>dev</code> / <code>dev</code>
        </p>
      )}
    </div>
  );
}