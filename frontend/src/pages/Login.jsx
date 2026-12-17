import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BrandMark from "../components/BrandMark";
import { GitHubIcon, GoogleIcon } from "../components/SocialIcons";
import { useToast } from "../components/useToast";
import { USER } from "../data/user";

const socialButton =
  "inline-flex items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low";

export default function Login() {
  const navigate = useNavigate();
  const showToast = useToast();
  const [email, setEmail] = useState(USER.email);
  const [password, setPassword] = useState("intellidocs-demo");
  const [showPassword, setShowPassword] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState(USER.email);
  const [resetSent, setResetSent] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    navigate("/dashboard");
  }

  function handleForgotSubmit(event) {
    event.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSent(true);
    showToast(`Password reset instructions prepared for ${resetEmail.trim()}.`);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-light-surface p-gutter-lg">
      <main className="flex w-full max-w-[420px] flex-col gap-gutter-lg">
        <div className="flex flex-col items-center gap-gutter-sm text-center">
          <BrandMark large />
          <span className="font-headline text-headline-md tracking-tight text-light-on-surface">
            IntelliDocs
          </span>
        </div>

        <section
          aria-labelledby="signin-heading"
          className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-sm"
        >
          <header className="flex flex-col gap-gutter-xs text-center">
            <h1
              id="signin-heading"
              className="text-balance font-headline text-headline-md text-light-on-surface"
            >
              Sign in to your workspace
            </h1>
            <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
              Ask questions, cite sources, and manage your documents.
            </p>
          </header>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button type="button" onClick={() => navigate("/dashboard")} className={socialButton}>
              <GoogleIcon />
              <span className="font-label text-label-md">Google</span>
            </button>
            <button type="button" onClick={() => navigate("/dashboard")} className={socialButton}>
              <GitHubIcon />
              <span className="font-label text-label-md">GitHub</span>
            </button>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div className="h-px flex-1 bg-light-outline-variant/60" />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              or continue with email
            </span>
            <div className="h-px flex-1 bg-light-outline-variant/60" />
          </div>

          <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="email-input"
                className="font-label text-label-md text-light-on-surface"
              >
                Work Email
              </label>
              <input
                id="email-input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label
                  htmlFor="password-input"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetSent(false);
                    setForgotOpen(true);
                  }}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  id="password-input"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low py-gutter-sm pl-gutter-md pr-10 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
            >
              <span className="font-label text-label-lg">Sign In</span>
            </button>
          </form>
        </section>

        <p className="text-center font-body text-body-sm text-light-on-surface-variant">
          New to IntelliDocs?
          <button
            type="button"
            onClick={() => navigate("/signup")}
            className="ml-1 font-label text-label-md text-light-primary hover:underline"
          >
            Create an account
          </button>
        </p>
      </main>

      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-gutter-md"
        >
          <div className="flex w-full max-w-md flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-xl">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2
                  id="reset-password-title"
                  className="font-headline text-headline-sm text-light-on-surface"
                >
                  Reset your password
                </h2>
                <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                  Enter your workspace email to receive a password reset link.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setForgotOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {resetSent ? (
              <div className="flex flex-col gap-gutter-md rounded border border-success/40 bg-success-container/40 p-gutter-md">
                <p className="font-body text-body-md text-on-success-container">
                  If an account exists for <strong>{resetEmail}</strong>, a reset link will be sent
                  once Supabase auth reset is connected.
                </p>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="self-end rounded bg-light-primary px-gutter-md py-gutter-xs font-label text-label-md text-light-on-primary"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="reset-email-input"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Work Email
                  </label>
                  <input
                    id="reset-email-input"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(event) => setResetEmail(event.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </div>
                <div className="flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container"
                  >
                    Send Reset Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
