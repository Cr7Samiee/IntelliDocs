
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, useSignIn } from "@clerk/react";
import BrandMark from "../components/BrandMark";
import { GitHubIcon, GoogleIcon } from "../components/SocialIcons";
import { useToast } from "../components/useToast";

const socialButton =
  "inline-flex items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low disabled:cursor-not-allowed disabled:opacity-50";

export default function Login() {
  const navigate = useNavigate();
  const showToast = useToast();
  const { signIn, fetchStatus } = useSignIn();
  const { isSignedIn, isLoaded } = useAuth();

  // Already signed in? Send them straight to the dashboard instead of
  // showing the login page (Clerk blocks social sign-in when a session
  // already exists and shows "you are already signed in").
  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) {
      navigate("/dashboard", { replace: true });
    }
  }, [isLoaded, isSignedIn, navigate]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Forgot-password state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetStep, setResetStep] = useState("email");
  const [resetError, setResetError] = useState("");

  const isLoading = fetchStatus === "fetching";

  function getErrorMessage(error) {
    return (
      error?.longMessage ||
      error?.message ||
      error?.errors?.[0]?.longMessage ||
      "Something went wrong. Please try again."
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    try {
      const { error } = await signIn.password({
        emailAddress: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(getErrorMessage(error));
        return;
      }

      if (signIn.status === "complete") {
        const { error: finalizeError } = await signIn.finalize();

        if (finalizeError) {
          setErrorMessage(getErrorMessage(finalizeError));
          return;
        }

        showToast("Welcome back!");
        navigate("/dashboard");
        return;
      }

      if (signIn.status === "needs_second_factor") {
        setErrorMessage(
          "Your account requires an additional verification step. Two-factor authentication needs to be configured in this login page."
        );
        return;
      }

      if (signIn.status === "needs_client_trust") {
        setErrorMessage(
          "This device requires additional verification. Please use the Clerk verification flow."
        );
        return;
      }

      setErrorMessage(
        "Sign-in is not complete. Please check your account's authentication requirements."
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  }

  async function handleSocialLogin(provider) {
    if (isSignedIn) {
      showToast("You are already signed in.");
      navigate("/dashboard");
      return;
    }

    setErrorMessage("");

    try {
      const { error } = await signIn.sso({
        strategy: `oauth_${provider}`,
        redirectCallbackUrl: `${window.location.origin}/sso-callback`,
        redirectUrl: `${window.location.origin}/dashboard`,
      });

      if (error) {
        setErrorMessage(getErrorMessage(error));
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  }

  async function handleSendResetCode(event) {
    event.preventDefault();
    setResetError("");

    try {
      const { error: createError } = await signIn.create({
        identifier: resetEmail.trim(),
      });

      if (createError) {
        setResetError(getErrorMessage(createError));
        return;
      }

      const { error: sendError } =
        await signIn.resetPasswordEmailCode.sendCode();

      if (sendError) {
        setResetError(getErrorMessage(sendError));
        return;
      }

      setResetStep("code");
      showToast("Password reset code sent to your email.");
    } catch (error) {
      setResetError(getErrorMessage(error));
    }
  }

  async function handleVerifyResetCode(event) {
    event.preventDefault();
    setResetError("");

    try {
      const { error } =
        await signIn.resetPasswordEmailCode.verifyCode({
          code: resetCode.trim(),
        });

      if (error) {
        setResetError(getErrorMessage(error));
        return;
      }

      setResetStep("password");
    } catch (error) {
      setResetError(getErrorMessage(error));
    }
  }

  async function handleSetNewPassword(event) {
    event.preventDefault();
    setResetError("");

    try {
      const { error } =
        await signIn.resetPasswordEmailCode.submitPassword({
          password: newPassword,
          signOutOfOtherSessions: true,
        });

      if (error) {
        setResetError(getErrorMessage(error));
        return;
      }

      if (signIn.status === "complete") {
        const { error: finalizeError } = await signIn.finalize();

        if (finalizeError) {
          setResetError(getErrorMessage(finalizeError));
          return;
        }

        setForgotOpen(false);
        showToast("Password reset successfully!");
        navigate("/dashboard");
        return;
      }

      setResetError(
        "Password reset is not complete. Additional verification may be required."
      );
    } catch (error) {
      setResetError(getErrorMessage(error));
    }
  }

  function openForgotPassword() {
    setResetEmail(email);
    setResetCode("");
    setNewPassword("");
    setResetError("");
    setResetStep("email");
    setForgotOpen(true);
  }

  function closeForgotPassword() {
    setForgotOpen(false);
    setResetError("");
    setResetStep("email");
    setResetCode("");
    setNewPassword("");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-light-surface p-gutter-md sm:p-gutter-lg">
      <main className="flex w-full max-w-[420px] flex-col gap-gutter-lg">
        <div className="flex flex-col items-center gap-gutter-sm text-center">
          <BrandMark large />
          <span className="font-headline text-headline-md tracking-tight text-light-on-surface">
            IntelliDocs
          </span>
        </div>

        <section
          aria-labelledby="signin-heading"
          className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm sm:p-gutter-xl"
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
            <button
              type="button"
              onClick={() => handleSocialLogin("google")}
              disabled={isLoading}
              className={socialButton}
            >
              <GoogleIcon />
              <span className="font-label text-label-md">Google</span>
            </button>

            <button
              type="button"
              onClick={() => handleSocialLogin("github")}
              disabled={isLoading}
              className={socialButton}
            >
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

          <form
            className="flex flex-col gap-gutter-md"
            onSubmit={handleSubmit}
          >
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
                  onClick={openForgotPassword}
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
                  <span
                    className="material-symbols-outlined text-title-md"
                    aria-hidden="true"
                  >
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="rounded border border-light-error/40 bg-light-error-container/30 p-3 text-sm text-light-error"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex w-full items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change ease-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
            >
              <span className="font-label text-label-lg">
                {isLoading ? "Signing In..." : "Sign In"}
              </span>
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
          <div className="flex w-full max-w-md flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-xl sm:p-gutter-xl">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2
                  id="reset-password-title"
                  className="font-headline text-headline-sm text-light-on-surface"
                >
                  Reset your password
                </h2>

                <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
                  {resetStep === "email" &&
                    "Enter your email to receive a password reset code."}

                  {resetStep === "code" &&
                    "Enter the verification code sent to your email."}

                  {resetStep === "password" &&
                    "Choose a new password for your account."}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close modal"
                onClick={closeForgotPassword}
                className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span
                  className="material-symbols-outlined text-title-lg"
                  aria-hidden="true"
                >
                  close
                </span>
              </button>
            </div>

            {resetStep === "email" && (
              <form
                onSubmit={handleSendResetCode}
                className="flex flex-col gap-gutter-md"
              >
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

                {resetError && (
                  <p role="alert" className="text-sm text-light-error">
                    {resetError}
                  </p>
                )}

                <div className="flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={closeForgotPassword}
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                  >
                    {isLoading ? "Sending..." : "Send Reset Code"}
                  </button>
                </div>
              </form>
            )}

            {resetStep === "code" && (
              <form
                onSubmit={handleVerifyResetCode}
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="reset-code-input"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    Verification Code
                  </label>

                  <input
                    id="reset-code-input"
                    type="text"
                    required
                    value={resetCode}
                    onChange={(event) => setResetCode(event.target.value)}
                    placeholder="Enter the code from your email"
                    className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </div>

                {resetError && (
                  <p role="alert" className="text-sm text-light-error">
                    {resetError}
                  </p>
                )}

                <div className="flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setResetStep("email")}
                    className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    Back
                  </button>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                  >
                    {isLoading ? "Verifying..." : "Verify Code"}
                  </button>
                </div>
              </form>
            )}

            {resetStep === "password" && (
              <form
                onSubmit={handleSetNewPassword}
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="new-password-input"
                    className="font-label text-label-md text-light-on-surface"
                  >
                    New Password
                  </label>

                  <input
                    id="new-password-input"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="Enter your new password"
                    className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </div>

                {resetError && (
                  <p role="alert" className="text-sm text-light-error">
                    {resetError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                >
                  {isLoading ? "Updating..." : "Set New Password"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
