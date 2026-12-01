import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { ShieldCheck, MailCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authService } from "../services/authService";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { InputField } from "../components/ui/Field";
import BrandMark from "../components/BrandMark";
import { extractErrorMessage } from "../utils/errorHandler";

type LoginMode = "otp" | "password";

const getHomePath = (role: string) =>
  role === "superadmin"
    ? "/super-admin"
    : role === "admin" || role === "hr"
      ? "/admin"
      : "/dashboard";

const getAccessContext = () => {
  const host = window.location.hostname.toLowerCase();
  if (host === "sup" || host.startsWith("sup.") || host === "sup.localhost") {
    return "super";
  }
  if (
    host === "admin" ||
    host.startsWith("admin.") ||
    host === "admin.localhost"
  ) {
    return "admin";
  }
  return "employee";
};

const Login = () => {
  const { login, setSession, user, isInitialized, isLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const accessContext = getAccessContext();
  const isSuperHost = accessContext === "super";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpFocused, setOtpFocused] = useState(false);
  const [mode, setMode] = useState<LoginMode>(isSuperHost ? "password" : "otp");
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [demoAdmin, setDemoAdmin] = useState<{
    email: string;
    otp: string;
  } | null>(null);
  const [demoAdminError, setDemoAdminError] = useState("");
  const otpInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let active = true;
    authService
      .demoCredentials()
      .then((credentials) => {
        const demoCredential = credentials.find(
          (credential) => credential.role === "admin" && credential.otp,
        );
        if (!active) return;
        if (demoCredential?.otp) {
          setDemoAdmin({
            email: demoCredential.email,
            otp: demoCredential.otp,
          });
        } else {
          setDemoAdminError(
            "Demo admin login is not configured. Set DEMO_ADMIN_EMAIL and DEMO_ADMIN_OTP, then run the development seed.",
          );
        }
      })
      .catch(() => {
        if (active) {
          setDemoAdminError(
            "Demo admin login details could not be loaded from the backend.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (isInitialized && user) {
    const redirectTo =
      (location.state as { from?: string })?.from || getHomePath(user.role);
    return <Navigate to={redirectTo} replace />;
  }

  const handleRequestOtp = async () => {
    if (!email) {
      setFormError("Enter the work email to receive the OTP.");
      return;
    }

    setFormError("");
    setOtpLoading(true);
    try {
      const { message } = await authService.requestOtp(email);
      setOtpRequested(true);
      setOtp("");
      showToast(message, "success");
      window.requestAnimationFrame(() => otpInputRef.current?.focus());
    } catch (error) {
      const message = extractErrorMessage(error);
      setFormError(message);
      showToast(message, "error");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    try {
      const effectiveMode = isSuperHost ? mode : "otp";

      if (effectiveMode === "password") {
        const loggedInUser = await login(email, password);
        showToast("Logged in successfully!", "success");
        navigate(
          getHomePath(loggedInUser.role),
          { replace: true },
        );
        return;
      }

      if (!/^\d{6}$/.test(otp)) {
        setFormError("Enter the complete 6-digit OTP from your email.");
        return;
      }

      const { token, user: loggedInUser } = await authService.loginWithOtp(
        email,
        otp,
      );
      setSession(token, loggedInUser);
      showToast("Logged in successfully!", "success");
      navigate(
        getHomePath(loggedInUser.role),
        { replace: true },
      );
    } catch (error) {
      const message = extractErrorMessage(error);
      setFormError(message);
      showToast(message, "error");
    }
  };

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-r border-white/5 bg-gradient-to-br from-primary-950 via-primary-950 to-secondary-950 px-10 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0">
          <div className="ambient-orb ambient-orb-cyan -left-24 top-16 h-72 w-72" />
          <div className="ambient-orb ambient-orb-blue bottom-0 right-0 h-80 w-80" />
        </div>
        <BrandMark />
        <div className="relative max-w-md">
          <p className="font-heading text-5xl font-semibold leading-tight">
            A quieter way to run people operations.
          </p>
          <p className="mt-5 text-sm leading-7 text-primary-200">
            Attendance, leave, and payroll in one composed workspace — made to
            look as considered on a phone as it does on a desk.
          </p>
        </div>
        <p className="relative border-t border-white/10 pt-5 text-xs uppercase tracking-[0.24em] text-secondary-300">
          Confidential · Composed · Current
        </p>
      </aside>

      <div className="flex min-h-[100dvh] items-center justify-center px-4 py-8 sm:px-8 sm:py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <BrandMark tone="light" />
          </div>
          <p className="page-kicker text-center lg:text-left">Welcome back</p>
          <h1 className="page-title text-center lg:text-left">Sign in</h1>
          <p className="page-subtitle text-center lg:text-left">
            Use your work email to continue.
          </p>
          {import.meta.env.DEV && demoAdmin && (
            <div className="mt-5 rounded-xl border border-primary-200 bg-primary-50/60 p-4 text-sm dark:border-night-line dark:bg-night-panel/60">
              <p className="font-semibold text-primary-900 dark:text-ink">
                Development demo admin
              </p>
              <p className="mt-1 text-primary-700 dark:text-ink-soft">
                {demoAdmin.email} · OTP {demoAdmin.otp}
              </p>
              <button
                type="button"
                className="mt-3 text-xs font-semibold text-primary-700 underline underline-offset-2 dark:text-ink-soft"
                onClick={() => {
                  setMode("otp");
                  setEmail(demoAdmin.email);
                  setOtp(demoAdmin.otp);
                  setOtpRequested(true);
                  setFormError("");
                }}
              >
                Use demo account
              </button>
            </div>
          )}
          {import.meta.env.DEV && demoAdminError && (
            <p
              className="mt-4 text-center text-sm text-amber-700 dark:text-amber-300 lg:text-left"
              role="status"
            >
              {demoAdminError}
            </p>
          )}

          <Card
            variant="input"
            as="form"
            className="mt-8 space-y-5"
            onSubmit={handleSubmit}
          >
            {formError && (
              <div className="alert-error" role="alert">
                {formError}
              </div>
            )}

            {isSuperHost && (
              <div className="flex rounded-xl border border-primary-200 bg-primary-50/60 p-1 dark:border-night-line dark:bg-night-panel/60">
                <button
                  type="button"
                  onClick={() => setMode("otp")}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${mode === "otp" ? "bg-white text-primary-900 shadow-sm dark:bg-night-panel dark:text-ink" : "text-primary-600 dark:text-ink-muted"}`}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <MailCheck className="h-4 w-4" aria-hidden="true" /> Email
                    OTP
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("password")}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${mode === "password" ? "bg-white text-primary-900 shadow-sm dark:bg-night-panel dark:text-ink" : "text-primary-600 dark:text-ink-muted"}`}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Super
                    admin
                  </span>
                </button>
              </div>
            )}

            <InputField
              id="email"
              label="Email"
              type="email"
              required
              aria-required="true"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setOtpRequested(false);
                setOtp("");
              }}
              placeholder="you@company.com"
              autoComplete="email"
            />

            {isSuperHost && mode === "password" ? (
              <InputField
                id="password"
                label="Password"
                type="password"
                required
                aria-required="true"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    className="inline-flex min-h-10 items-center px-2 py-2 text-xs font-medium text-primary-700 underline underline-offset-2 dark:text-ink-soft"
                    onClick={() => void handleRequestOtp()}
                    disabled={otpLoading || !email}
                  >
                    {otpLoading
                      ? "Sending…"
                      : otpRequested
                        ? "Resend OTP"
                        : "Request OTP"}
                  </button>
                </div>
                <div className="space-y-2">
                  <label
                        htmlFor="otp"
                        className="block text-sm font-medium text-primary-800 dark:text-ink-soft"
                  >
                        6-digit verification code
                  </label>
                  <div className="relative">
                        <div
                          className="grid grid-cols-6 gap-2"
                          aria-hidden="true"
                        >
                          {Array.from({ length: 6 }, (_, index) => {
                            const isCurrent =
                              otpFocused && otp.length < 6 && index === otp.length;
                            return (
                              <div
                                key={index}
                                className={`flex h-14 min-w-0 items-center justify-center rounded-xl border-2 text-xl font-semibold transition-colors ${
                                  isCurrent
                                    ? "border-secondary-400 bg-secondary-50 ring-4 ring-secondary-200/60 dark:bg-secondary-400/10 dark:ring-secondary-400/20"
                                    : otp[index]
                                      ? "border-primary-300 bg-white text-primary-900 dark:border-night-line dark:bg-night-raised dark:text-ink"
                                      : "border-primary-200 bg-white/70 text-primary-900 dark:border-night-line dark:bg-night-panel"
                                }`}
                              >
                                {otp[index] ?? ""}
                              </div>
                            );
                          })}
                        </div>
                        <input
                          ref={otpInputRef}
                          id="otp"
                          name="otp"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="[0-9]*"
                          maxLength={6}
                          aria-label="6-digit verification code"
                          aria-describedby="otp-help"
                          value={otp}
                          onChange={(event) =>
                            setOtp(
                              event.target.value.replace(/\D/g, "").slice(0, 6),
                            )
                          }
                          onFocus={() => setOtpFocused(true)}
                          onBlur={() => setOtpFocused(false)}
                          className="absolute inset-0 h-full w-full cursor-text opacity-0"
                        />
                  </div>
                  <p
                        id="otp-help"
                        className="text-xs leading-5 text-primary-500 dark:text-ink-muted"
                  >
                        {otpRequested
                          ? "Enter the code sent to your email. Your device may offer to fill it automatically."
                          : "Request a code to sign in. Paste the 6 digits or use your device's one-time-code suggestion."}
                  </p>
                </div>
              </div>
            )}

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isLoading}
              disabled={
                !email ||
                (isSuperHost && mode === "password"
                  ? !password
                  : otp.length !== 6) ||
                isLoading
              }
            >
              {isSuperHost && mode === "password"
                ? "Sign In as Super Admin"
                : "Verify OTP & Sign In"}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Login;
