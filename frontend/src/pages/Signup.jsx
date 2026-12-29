
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, useSignUp } from "@clerk/react";
import BrandMark from "../components/BrandMark";
import { GitHubIcon, GoogleIcon } from "../components/SocialIcons";
import { useToast } from "../components/useToast";

const requirements = [
  { label: "8+ characters", test: (pw) => pw.length >= 8 },
  { label: "Uppercase letter", test: (pw) => /[A-Z]/.test(pw) },
  { label: "Lowercase letter", test: (pw) => /[a-z]/.test(pw) },
  { label: "Number", test: (pw) => /[0-9]/.test(pw) },
  { label: "Special character", test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

const inputClass =
  "w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary";

const socialButton =
  "flex items-center justify-center gap-gutter-xs rounded border border-light-outline-variant px-gutter-md py-gutter-sm hover:bg-light-surface-container-low disabled:opacity-50";

export default function Signup() {
  const navigate = useNavigate();
  const { signUp, fetchStatus } = useSignUp();
  const { isSignedIn, isLoaded } = useAuth();
  const showToast = useToast();

  // Already signed in? Send them straight to the dashboard instead of
  // showing the signup page (Clerk blocks social sign-up when a session
  // already exists and shows "you are already signed in").
  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) {
      navigate("/dashboard", { replace: true });
    }
  }, [isLoaded, isSignedIn, navigate]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState("");
  const [verificationStep, setVerificationStep] = useState(false);

  const isLoading = fetchStatus === "fetching";

  const checks = requirements.map((item) => item.test(password));
  const score = checks.filter(Boolean).length;

  const strength =
    score <= 2 ? "Weak" : score <= 4 ? "Medium" : "Strong";

  const strengthColor =
    score <= 2
      ? "bg-light-error"
      : score <= 4
        ? "bg-warning"
        : "bg-success";

  const match =
    confirmPassword.length > 0 && password === confirmPassword;

  function getErrorMessage(error) {
    return (
      error?.longMessage ||
      error?.message ||
      error?.errors?.[0]?.longMessage ||
      "Something went wrong. Please try again."
    );
  }

  function validateForm() {
    const newErrors = {};

    if (!name.trim()) {
      newErrors.name = "Full name is required.";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      newErrors.email = "Email is required.";
    } else if (!emailPattern.test(email)) {
      newErrors.email = "Enter a valid email address.";
    }

    if (score !== 5) {
      newErrors.password = "Please satisfy all password requirements.";
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (!match) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setGeneralError("");

    if (!validateForm()) return;

    try {
      const nameParts = name.trim().split(/\s+/);
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(" ");

      const { error } = await signUp.password({
        emailAddress: email.trim(),
        password,
        firstName,
        lastName,
      });

      if (error) {
        setGeneralError(getErrorMessage(error));
        return;
      }

      const { error: verificationError } =
        await signUp.verifications.sendEmailCode();

      if (verificationError) {
        setGeneralError(getErrorMessage(verificationError));
        return;
      }

      setVerificationStep(true);
    } catch (error) {
      setGeneralError(getErrorMessage(error));
    }
  }

  async function handleVerify(event) {
    event.preventDefault();
    setGeneralError("");

    if (!code.trim()) {
      setGeneralError("Please enter your verification code.");
      return;
    }

    try {
      const { error } =
        await signUp.verifications.verifyEmailCode({
          code: code.trim(),
        });

      if (error) {
        setGeneralError(getErrorMessage(error));
        return;
      }

      if (signUp.status === "complete") {
        const { error: finalizeError } = await signUp.finalize();

        if (finalizeError) {
          setGeneralError(getErrorMessage(finalizeError));
          return;
        }

        navigate("/dashboard");
      } else {
        setGeneralError(
          "Your signup is not complete yet. Additional verification may be required."
        );
      }
    } catch (error) {
      setGeneralError(getErrorMessage(error));
    }
  }

  async function handleResendCode() {
    setGeneralError("");

    try {
      const { error } =
        await signUp.verifications.sendEmailCode();

      if (error) {
        setGeneralError(getErrorMessage(error));
        return;
      }

      setGeneralError("A new verification code has been sent.");
    } catch (error) {
      setGeneralError(getErrorMessage(error));
    }
  }

  async function handleSocialSignup(provider) {
    if (isSignedIn) {
      showToast("You are already signed in.");
      navigate("/dashboard");
      return;
    }

    setGeneralError("");

    try {
      const { error } = await signUp.sso({
        strategy: `oauth_${provider}`,
        redirectCallbackUrl: `${window.location.origin}/sso-callback`,
        redirectUrl: `${window.location.origin}/dashboard`,
      });

      if (error) {
        setGeneralError(getErrorMessage(error));
      }
    } catch (error) {
      setGeneralError(getErrorMessage(error));
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-light-surface p-gutter-md sm:p-gutter-lg">
      <main className="flex w-full max-w-[420px] flex-col gap-gutter-lg">

        {/* Brand */}
        <div className="flex flex-col items-center gap-gutter-sm text-center">
          <BrandMark large />

          <span className="font-headline text-headline-md tracking-tight text-light-on-surface">
            IntelliDocs
          </span>
        </div>

        {/* Signup Card */}
        <section className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm sm:p-gutter-xl">

          <header className="flex flex-col gap-gutter-xs text-center">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {verificationStep
                ? "Verify your email"
                : "Create your workspace"}
            </h1>

            <p className="text-body-md text-light-on-surface-variant">
              {verificationStep
                ? `Enter the verification code sent to ${email}.`
                : "Start indexing documents and asking AI with citations."}
            </p>
          </header>

          {!verificationStep ? (
            <>
              {/* Social Signup */}
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => handleSocialSignup("google")}
                  disabled={isLoading}
                  className={socialButton}
                >
                  <GoogleIcon />
                  <span className="font-label text-label-md">Google</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialSignup("github")}
                  disabled={isLoading}
                  className={socialButton}
                >
                  <GitHubIcon />
                  <span className="font-label text-label-md">GitHub</span>
                </button>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-gutter-sm">
                <div className="h-px flex-1 bg-light-outline-variant/60" />

                <span className="text-body-sm text-light-on-surface-variant">
                  or sign up with email
                </span>

                <div className="h-px flex-1 bg-light-outline-variant/60" />
              </div>

              {/* Registration Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col gap-gutter-md"
              >

                {/* Full Name */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="fullname" className="font-label text-label-md">
                    Full Name
                  </label>

                  <input
                    data-testid="name-input"
                    id="fullname"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className={inputClass}
                  />

                  {errors.name && (
                    <p className="text-sm text-light-error">{errors.name}</p>
                  )}
                </div>

                {/* Email */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="email" className="font-label text-label-md">
                    Email Address
                  </label>

                  <input
                    data-testid="email-input"
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className={inputClass}
                  />

                  {errors.email && (
                    <p className="text-sm text-light-error">{errors.email}</p>
                  )}
                </div>

                {/* Password */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="password" className="font-label text-label-md">
                    Password
                  </label>

                  <div className="relative">
                    <input
                      data-testid="password-input"
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((prev) => ({
                          ...prev,
                          password: "",
                        }));
                      }}
                      placeholder="Create a strong password"
                      className={`${inputClass} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      <span className="material-symbols-outlined">
                        {showPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>

                  {/* Password Strength */}
                  <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                    <div className="flex justify-between">
                      <span className="text-body-sm text-light-on-surface-variant">
                        Password strength
                      </span>

                      <span
                        data-testid="password-strength"
                        data-strength={strength}
                        className="font-label text-label-md"
                      >
                        {strength}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-gutter-xs">
                      {[0, 1, 2].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 rounded-full transition-colors ${
                            score >= [1, 3, 5][bar]
                              ? strengthColor
                              : "bg-light-surface-container-highest"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Password Checklist */}
                  <ul className="grid grid-cols-2 gap-x-gutter-sm gap-y-gutter-xs pt-gutter-xs">
                    {requirements.map((item, index) => (
                      <li
                        key={item.label}
                        className={`flex items-center gap-gutter-xs text-body-sm ${
                          checks[index]
                            ? "text-success"
                            : "text-light-on-surface-variant"
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-sm">
                          {checks[index]
                            ? "check_circle"
                            : "radio_button_unchecked"}
                        </span>

                        {item.label}
                      </li>
                    ))}
                  </ul>

                  {errors.password && (
                    <p className="text-sm text-light-error">
                      {errors.password}
                    </p>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="confirm" className="font-label text-label-md">
                    Confirm Password
                  </label>

                  <div className="relative">
                    <input
                      data-testid="confirm-password-input"
                      id="confirm"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setErrors((prev) => ({
                          ...prev,
                          confirmPassword: "",
                        }));
                      }}
                      placeholder="Re-enter your password"
                      className={`${inputClass} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                      aria-label={showConfirm ? "Hide password" : "Show password"}
                    >
                      <span className="material-symbols-outlined">
                        {showConfirm ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>

                  {confirmPassword && (
                    <p
                      className={`flex items-center gap-gutter-xs text-body-sm ${
                        match ? "text-success" : "text-light-error"
                      }`}
                    >
                      <span className="material-symbols-outlined text-title-sm">
                        {match ? "check_circle" : "cancel"}
                      </span>

                      {match
                        ? "Passwords match"
                        : "Passwords do not match"}
                    </p>
                  )}

                  {errors.confirmPassword && (
                    <p className="text-sm text-light-error">
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                {generalError && (
                  <p role="alert" className="rounded border border-light-error/40 bg-light-error-container/30 p-3 text-sm text-light-error">
                    {generalError}
                  </p>
                )}

                {/* Submit */}
                <button
                  data-testid="signup-button"
                  type="submit"
                  disabled={isLoading}
                  className="w-full rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="font-label text-label-lg">
                    {isLoading ? "Creating Account..." : "Create Account"}
                  </span>
                </button>
              </form>
            </>
          ) : (
            /* Email Verification */
            <form
              onSubmit={handleVerify}
              className="flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="verification-code" className="font-label text-label-md">
                  Email Verification Code
                </label>

                <input
                  id="verification-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter the code from your email"
                  className={inputClass}
                />
              </div>

              {generalError && (
                <p role="alert" className="rounded border border-light-error/40 bg-light-error-container/30 p-3 text-sm text-light-error">
                  {generalError}
                </p>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm hover:bg-light-primary-container disabled:opacity-60"
              >
                <span className="font-label text-label-lg">
                  {isLoading ? "Verifying..." : "Verify Email"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleResendCode}
                disabled={isLoading}
                className="font-label text-label-md text-light-primary hover:underline disabled:opacity-50"
              >
                Resend verification code
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerificationStep(false);
                  setGeneralError("");
                }}
                className="font-label text-label-md text-light-on-surface-variant hover:underline"
              >
                Back to signup
              </button>
            </form>
          )}
        </section>

        {/* Login Link */}
        <p className="text-center text-body-sm text-light-on-surface-variant">
          Already have an account?

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="ml-1 font-label text-label-md text-light-primary hover:underline"
          >
            Sign in
          </button>
        </p>

      </main>
    </div>
  );
}