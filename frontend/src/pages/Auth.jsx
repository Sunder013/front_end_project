// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Mail,
  KeyRound,
  CheckCircle2,
  Activity,
  LockKeyhole,
  FlaskConical,
  Pause,
  Play,
} from "lucide-react";
import { Brand, Badge } from "../components/ui";
import { supabase, useAuth } from "../services/auth";
import { messageOf } from "../services/api";
export function Landing() {
  const videoRef = useRef(null);
  const [autoplay] = useState(
    () => !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );
  const [playing, setPlaying] = useState(false);

  function toggleVideo() {
    const video = videoRef.current;
    if (video.paused) {
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }

  return (
    <div className="landing">
      <header className="public-header">
        <Link to="/" aria-label="Sentriova home">
          <Brand />
        </Link>
        <nav>
          <a href="#how-it-works">How it works</a>
          <Link className="button secondary" to="/login">
            Sign in
          </Link>
        </nav>
      </header>
      <main>
        <div className="hero">
          <div className="hero-copy">
            <Badge tone="teal">
              <span className="live-dot" /> INTELLIGENT SECURITY OPERATIONS
            </Badge>
            <h1>
              See the signal.
              <br />
              <span>Own the response.</span>
            </h1>
            <p>
              Bring unusual activity into focus. Understand model predictions,
              investigate incidents, and make confident, auditable decisions.
            </p>
            <div className="hero-buttons">
              <Link to="/login" className="button">
                Sign In <ArrowRight size={17} />
              </Link>
              <Link to="/register" className="button secondary">
                Create an account
              </Link>
            </div>
            <div className="hero-proof">
              <span>
                <ShieldCheck size={15} />
                Human-approved responses
              </span>
              <span>
                <Activity size={15} />
                Explainable anomaly detection
              </span>
            </div>
          </div>
          <div className="hero-console hero-video-panel">
            <video
              ref={videoRef}
              className="hero-video"
              src="/videos/logo.mp4"
              autoPlay={autoplay}
              muted
              loop
              playsInline
              preload={autoplay ? "auto" : "metadata"}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => setPlaying(false)}
              aria-label="Sentriova security animation"
            />
            <button type="button" className="hero-video-control" onClick={toggleVideo}
              aria-label={playing ? "Pause animation" : "Play animation"}>
              {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <section id="how-it-works" className="landing-features">
          {[
            [
              Activity,
              "01 / DETECT",
              "Find patterns in the noise",
              "A real IsolationForest model identifies unusual combinations of application metrics.",
            ],
            [
              ShieldCheck,
              "02 / INVESTIGATE",
              "Context before conclusions",
              "Explore readings, expected ranges and transparent rule-derived severity.",
            ],
            [
              LockKeyhole,
              "03 / RESPOND",
              "You stay in control",
              "Review the impact, approve a simulated response and preserve the audit trail.",
            ],
          ].map(([Icon, n, t, d]) => (
            <article key={n}>
              <Icon size={25} />
              <p className="eyebrow">{n}</p>
              <h2>{t}</h2>
              <p className="muted">{d}</p>
            </article>
          ))}
        </section>
      </main>
      <footer className="public-footer">
        <Brand />
        <p>
          © 2026 · Developed by Akula Syam Sunder
        </p>
        <Link to="/login">
          Enter workspace <ArrowRight size={14} />
        </Link>
      </footer>
    </div>
  );
}
export function AuthPage({ view = "login" }) {
  const [params] = useSearchParams(),
    navigate = useNavigate();
  const { user, login, demoLogin, registerLocal, service, retryService, hydrate, error: sessionError } = useAuth();
  const local = service?.mode === "demo";
  const quickLogin = local && service.quick_login;
  const offline = service?.mode === "offline";
  const needsCloudSetup = service?.mode === "supabase" && (!service.configured || !supabase);
  const unavailable = service === null || offline || needsCloudSetup;
  const [name, setName] = useState(""),
    [email, setEmail] = useState(params.get("email") || ""),
    [password, setPassword] = useState(""),
    [token, setCode] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    setError("");
    setNotice("");
  }, [view]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  useEffect(() => {
    if (user && view === "login") navigate("/app", { replace: true });
  }, [user, view, navigate]);
  const title = {
    login: "Welcome back.",
    register: "Create your workspace identity.",
    verify: "Check your inbox.",
    forgot: "Let’s get you back in.",
    reset: "Choose a new password.",
  }[view];
  const description = {
    login: "Sign in to see the signal in your security data.",
    register: local
      ? "Create a local account with a sample email and password."
      : "Start with a verified account. Every new member joins as a user.",
    verify: "Enter the verification code sent to your email address.",
    forgot: "We’ll send a secure password recovery link.",
    reset: "Use at least 12 characters for a strong password.",
  }[view];
  async function submit(e) {
    e.preventDefault();
    if (unavailable) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (view === "login") {
        await login(email, password);
        navigate("/app");
        return;
      }
      if (view === "register" && local) {
        await registerLocal(name, email, password);
        navigate("/app");
        return;
      }
      if (!supabase)
        throw new Error(
          "Cloud authentication is not configured yet. Real email verification requires Supabase and SMTP setup.",
        );
      let result;
      if (view === "register") {
        result = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name },
            emailRedirectTo: window.location.origin + "/login",
          },
        });
        if (result.error) throw result.error;
        navigate("/verify?email=" + encodeURIComponent(email));
        setCooldown(60);
      }
      if (view === "verify") {
        if (!/^\d{6,10}$/.test(token))
          throw new Error("Enter the 6–10 digit code from your email.");
        result = await supabase.auth.verifyOtp({ email, token, type: "email" });
        if (result.error) throw result.error;
        await hydrate(result.data.session?.access_token, "cloud");
        navigate("/app");
      }
      if (view === "forgot") {
        result = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset",
        });
        if (result.error) throw result.error;
        setNotice(
          "If this account exists, a recovery link will arrive shortly.",
        );
      }
      if (view === "reset") {
        result = await supabase.auth.updateUser({ password });
        if (result.error) throw result.error;
        setNotice("Password updated. You can open your workspace.");
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setError("");
    try {
      if (!supabase)
        throw new Error("Configure cloud authentication to send a real email.");
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
      setCooldown(60);
      setNotice(
        "A new code has been requested. Check your inbox and spam folder.",
      );
    } catch (err) {
      setError(messageOf(err));
    }
  }
  async function demo(role) {
    setBusy(true);
    setError("");
    try {
      await demoLogin(role);
      navigate("/app");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  if (local && ["verify", "forgot", "reset"].includes(view)) {
    return <Navigate to="/login" replace />;
  }
  return (
    <div className="auth-page">
      <aside className="auth-story">
        <Link to="/" aria-label="Sentriova home">
          <Brand />
        </Link>
        <div>
          <Badge tone="teal">YOUR SECURITY, IN PERSPECTIVE</Badge>
          <h1>
            Less noise.
            <br />
            More understanding.
          </h1>
          <p>
            One clear workspace for monitoring, investigation, and thoughtful
            response.
          </p>
          <div className="auth-story-card">
            <ShieldCheck size={30} />
            <div>
              <strong>Built around trust</strong>
              <p>
                Verified identities. Explicit permissions.
                <br />A human at every decision.
              </p>
            </div>
          </div>
        </div>
        <p className="small muted">
          SENTRIOVA AI / SECURITY OPERATIONS PLATFORM
        </p>
      </aside>
      <main className="auth-main">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} />
          Back to home
        </Link>
        <div className="auth-form-wrap">
          <span className="auth-emblem">
            {view === "verify" ? <Mail /> : <KeyRound />}
          </span>
          <h1>{title}</h1>
          <p className="muted auth-description">{description}</p>
          {service === null && <p role="status" className="setup-note">Checking the monitoring service…</p>}
          {offline && (
            <div className="setup-note">
              <p role="status">
                {supabase
                  ? "The monitoring service is unavailable. Try again shortly."
                  : "The local API is unavailable. Start Sentriova and use the address in the launcher window."}
              </p>
              <button type="button" className="text-button" onClick={() => {
                setError("");
                retryService();
              }}>Retry connection</button>
            </div>
          )}
          {needsCloudSetup && (
            <p role="status" className="setup-note">
              Hosted sign-in requires Supabase configuration. For the Windows demo, run Start_Sentriova.cmd.
            </p>
          )}
          <form onSubmit={submit}>
            {view === "register" && (
              <label>
                Full name
                <input
                  required
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {view !== "reset" && (
              <label>
                Email address
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
            )}
            {["login", "register", "reset"].includes(view) && (
              <label>
                Password
                <input
                  required
                  type="password"
                  minLength={view === "login" ? 1 : local ? 8 : 12}
                  maxLength={128}
                  autoComplete={
                    view === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    view === "login"
                      ? "Enter your password"
                      : local ? "At least 8 characters" : "At least 12 characters"
                  }
                />
              </label>
            )}
            {view === "verify" && (
              <label>
                Verification code
                <input
                  className="otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  pattern="[0-9]{6,10}"
                  maxLength={10}
                  value={token}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                />
              </label>
            )}
            {view === "login" && !local && !unavailable && (
              <Link to="/forgot" className="forgot-link">
                Forgot password?
              </Link>
            )}
            {(error || sessionError) && (
              <p role="alert" className="form-error">
                {error || sessionError}
              </p>
            )}
            {notice && (
              <p role="status" className="form-success">
                <CheckCircle2 size={16} />
                {notice}
              </p>
            )}
            <button disabled={busy || unavailable} className="button full" type="submit">
              {busy
                ? "Connecting…"
                : {
                  login: "Sign in to workspace",
                  register: "Create account",
                  verify: "Verify email",
                  forgot: "Send recovery link",
                  reset: "Update password",
                }[view]}
              <ArrowRight size={16} />
            </button>
          </form>
          {view === "verify" && (
            <button
              className="text-button"
              disabled={cooldown > 0 || unavailable}
              onClick={resend}
            >
              {cooldown > 0
                ? `Resend in ${cooldown}s`
                : "Resend verification code"}
            </button>
          )}
          {notice && view === "reset" && (
            <Link className="button secondary full" to="/app">
              Open workspace
            </Link>
          )}
          <p className="auth-switch">
            {view === "login" ? (
              <>
                New to Sentriova? <Link to="/register">Create an account</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            )}
          </p>
          {view === "login" && quickLogin && (
            <div className="demo-entry">
              <div className="divider">
                <span>LOCAL DEMONSTRATION</span>
              </div>
              <p>
                <FlaskConical size={16} />
                Synthetic data. Real Python ML. No email verification.
              </p>
              <div className="demo-buttons">
                <button
                  disabled={busy}
                  className="button secondary"
                  onClick={() => demo("admin")}
                >
                  Explore as Admin <ArrowRight size={15} />
                </button>
                <button
                  disabled={busy}
                  className="button secondary"
                  onClick={() => demo("user")}
                >
                  Explore as User <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
          <p className="auth-fineprint">
            <LockKeyhole size={13} />
            Your role is assigned by a trusted administrator.
          </p>
        </div>
      </main>
    </div>
  );
}
