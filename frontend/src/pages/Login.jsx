import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BrandMark from "../components/BrandMark";
import { useToast } from "../components/useToast";
import { USER } from "../data/user";

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.04 21.19 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.02A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.02 5.18l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.81 1.02 6.82l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.31 3.435 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.295 24 17.805 24 12.5 24 5.87 18.63.5 12 .5Z" />
    </svg>
  );
}

const socialButton =
  "inline-flex items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low";

export default function Login() {
  const navigate = useNavigate();
  const showToast = useToast();
  const [email, setEmail] = useState(USER.email);
  const [password, setPassword] = useState("intellidocs-demo");
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    navigate("/dashboard");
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
                  onClick={() => showToast("Password reset will be available once auth is connected.")}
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
            onClick={() => showToast("Account creation will be available once auth is connected.")}
            className="ml-1 font-label text-label-md text-light-primary hover:underline"
          >
            Create an account
          </button>
        </p>
      </main>
    </div>
  );
}
