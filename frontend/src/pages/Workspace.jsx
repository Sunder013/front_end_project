// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import { Fragment, useEffect, useState, useRef } from "react";
import {
  NavLink,
  Routes,
  Route,
  useNavigate,
  Link,
  useLocation,
} from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  Activity,
  LayoutDashboard,
  ShieldAlert,
  Sparkles,
  CheckCheck,
  FlaskConical,
  ScrollText,
  Settings,
  LogOut,
  Bell,
  Menu,
  Sun,
  Moon,
  Search,
  ArrowUpRight,
  ArrowRight,
  Radio,
  Clock3,
  CheckCircle2,
  Server,
  Network,
  KeyRound,
  RotateCcw,
  Download,
  Play,
  ShieldCheck,
  ChevronRight,
  User,
  Home,
  AlertTriangle,
  X,
  Check,
  Eye,
  SlidersHorizontal,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { useAuth } from "../services/auth";
import AccountsPage from "./AccountsPage";
import { get, post, patch, messageOf } from "../services/api";
import {
  Brand,
  Badge,
  Panel,
  PageHeading,
  Empty,
  Loading,
  ErrorState,
  MetricCard,
  Modal,
  IncidentsTable,
} from "../components/ui";
const scenarioNames = {
  traffic_spike: "Traffic spike",
  slow_endpoint: "Slow endpoint",
  failed_logins: "Failed-login surge",
};
const featureNames = {
  request_rate: "Requests / sec",
  latency_ms: "Latency (ms)",
  error_rate: "Error rate (%)",
  failed_logins: "Failed logins / min",
};
const timeLabel = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
const dateLabel = (value) =>
  new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const number = (value) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value ?? 0);
function useData(key, path, enabled = true) {
  return useQuery({
    queryKey: [key],
    queryFn: () => get(path),
    enabled,
    refetchInterval: 5000,
  });
}
function QueryView({ query, children }) {
  return query.isPending ? (
    <Loading />
  ) : query.isError ? (
    <ErrorState error={messageOf(query.error)} retry={() => query.refetch()} />
  ) : (
    children(query.data)
  );
}
function TrendChart({ items, feature = "request_rate", height = 260 }) {
  return (
    <div
      className="trend-chart"
      style={{ height }}
      role="img"
      aria-label={`${featureNames[feature]} across ${items.length} synthetic readings`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={items}
          margin={{ top: 15, right: 12, left: -16, bottom: 0 }}
        >
          <defs>
            <linearGradient
              id={"gradient-" + feature}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="var(--teal)" stopOpacity={0.3} />
              <stop offset="95%" stopColor="var(--teal)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--line)"
            strokeDasharray="3 5"
          />
          <XAxis
            dataKey="timestamp"
            tickFormatter={timeLabel}
            minTickGap={60}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <Tooltip
            labelFormatter={dateLabel}
            formatter={(value) => [number(value), featureNames[feature]]}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 10,
              color: "var(--text)",
              fontSize: 12,
            }}
          />
          <ReferenceLine
            y={feature === "request_rate" ? 75 : 130}
            stroke="var(--muted)"
            strokeDasharray="4 5"
          />
          <Area
            type="monotone"
            dataKey={feature}
            stroke="var(--teal)"
            strokeWidth={2.4}
            fill={"url(#gradient-" + feature + ")"}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export default function Workspace() {
  const { user, mode, logout } = useAuth(),
    client = useQueryClient(),
    navigate = useNavigate(),
    location = useLocation();
  const admin = user.role === "admin";
  const [mobile, setMobile] = useState(false),
    [notificationsOpen, setNotificationsOpen] = useState(false),
    [selected, setSelected] = useState(null),
    [toast, setToast] = useState(null),
    [search, setSearch] = useState("");
  const [theme, setTheme] = useState(
    () => localStorage.getItem("sentriova-theme") || "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("sentriova-theme", theme);
  }, [theme]);
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(id);
  }, [toast]);
  const metrics = useData("metrics", "/metrics"),
    incidents = useData("incidents", "/incidents"),
    notifications = useData("notifications", "/notifications"),
    model = useData("model", "/model"),
    audit = useData("audit", "/audit", admin);
  const pending = (incidents.data?.items || []).filter(
    (i) => !["resolved", "denied"].includes(i.status),
  );
  const unread = (notifications.data?.items || []).filter(
    (n) => !n.read,
  ).length;
  const seenNotifications = useRef(null);
  useEffect(() => {
    if (!notifications.data) return;
    const items = notifications.data.items;
    if (seenNotifications.current) {
      const added = items.filter((n) => !seenNotifications.current.has(n.id));
      if (added.length)
        setToast({
          text: `${added.length} new security update${added.length > 1 ? "s" : ""}. Open the notification center for details.`,
          type: "success",
        });
    }
    seenNotifications.current = new Set(items.map((n) => n.id));
  }, [notifications.data]);
  const notify = (text, type = "success") => setToast({ text, type });
  const refresh = () => client.invalidateQueries();
  const simulate = useMutation({
    mutationFn: (scenario) => post("/simulate", { scenario }),
    onSuccess: (incident) => {
      refresh();
      notify(
        `${scenarioNames[incident.scenario]} detected. Incident is ready for review.`,
      );
      setSelected(incident);
    },
    onError: (error) => notify(messageOf(error), "error"),
  });
  const reset = useMutation({
    mutationFn: () => post("/demo/reset"),
    onSuccess: () => {
      refresh();
      notify("Simulation returned to baseline. History is retained.");
    },
    onError: (error) => notify(messageOf(error), "error"),
  });
  const markRead = useMutation({
    mutationFn: (id) => patch("/notifications/" + id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["notifications"] }),
    onError: (error) => notify(messageOf(error), "error"),
  });
  const nav = admin
    ? [
        [LayoutDashboard, "Overview", ""],
        [ShieldAlert, "Incidents", "incidents"],
        [Sparkles, "AI Studio", "ai"],
        [CheckCheck, "Approvals", "approvals"],
        [FlaskConical, "Demo Control", "demo"],
        [ScrollText, "Audit Log", "audit"],
        ...(mode === "demo" ? [[User, "Users", "users"]] : []),
        [Settings, "Settings", "settings"],
      ]
    : [
        [Home, "My Overview", ""],
        [Bell, "My Alerts", "alerts"],
        [Clock3, "My Activity", "activity"],
        [User, "My Profile", "settings"],
      ];
  const shared = {
    metrics,
    incidents,
    model,
    audit,
    pending,
    admin,
    onSelect: setSelected,
    navigate,
    notify,
  };
  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobile && (
        <div className="nav-backdrop" onClick={() => setMobile(false)} />
      )}
      <aside
        className={`sidebar${admin ? " sidebar-admin" : ""}${mobile ? " open" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-content">
          <Link to="/" className="sidebar-brand" aria-label="Sentriova home">
            <Brand />
          </Link>
          <div className="workspace-switch">
            <span className="workspace-avatar">S</span>
            <div>
              <strong>Security workspace</strong>
              <small>
                {mode === "demo"
                  ? "Local demonstration"
                  : "Verified cloud account"}
              </small>
            </div>
            <Badge tone="subtle">{admin ? "ADMIN" : "USER"}</Badge>
          </div>
          <p className="nav-label">{admin ? "OPERATIONS" : "MY WORKSPACE"}</p>
          <nav>
            {nav.map(([Icon, label, path]) => (
              <NavLink
                key={path}
                to={"/app" + (path ? "/" + path : "")}
                end
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={18} />
                <span>{label}</span>
                {path === "approvals" && pending.length > 0 && (
                  <span className="nav-count">{pending.length}</span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="environment-card">
            <span className="live-dot" />
            <strong>Synthetic environment</strong>
            <p>
              Real ML. Simulated traffic.
              <br />
              Every response stays in your control.
            </p>
            <Link to={admin ? "/app/demo" : "/app/alerts"}>
              {admin ? "Explore scenarios" : "View your alerts"}
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>
        <button
          className="profile-button"
          onClick={() => navigate("/app/settings")}
        >
          <span className="avatar">{user.name?.slice(0, 1) || "S"}</span>
          <span>
            <strong>{user.name}</strong>
            <small>{admin ? "Administrator" : "Workspace member"}</small>
          </span>
          <Settings size={16} />
        </button>
      </aside>
      <div className="workspace-body">
        <header className="app-header">
          <div className="header-left">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb">
              Workspace <ChevronRight size={13} />{" "}
              <strong>
                {nav.find(
                  (n) =>
                    location.pathname === "/app" + (n[2] ? "/" + n[2] : ""),
                )?.[1] || "Page"}
              </strong>
            </span>
          </div>
          <div className="header-actions">
            <span className="connection">
              <span
                className={`live-dot ${metrics.isError ? "offline" : ""}`}
              />
              {metrics.isError ? "API offline" : "API connected"}
            </span>
            <button
              className="icon-button"
              aria-label={
                theme === "dark"
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="icon-button notification-button"
              aria-label={`Notifications, ${unread} unread`}
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell size={19} />
              {unread > 0 && <span className="notification-dot" />}
            </button>
            <span className="header-separator" />
            <button
              className="icon-button"
              aria-label="Sign out"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
            >
              <LogOut size={18} />
            </button>
            <span className="avatar header-avatar">
              {user.name?.slice(0, 1)}
            </span>
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="environment-banner">
            <span>
              <FlaskConical size={14} />
              {mode === "demo"
                ? "LOCAL DEMO IDENTITIES"
                : "VERIFIED CLOUD IDENTITY"}
              <span className="banner-divider" />
              Synthetic monitoring data · responses are simulated
            </span>
            <span className="mono">ISOLATION FOREST / V1</span>
          </div>
          <Routes>
            <Route index element={<Overview {...shared} />} />
            <Route
              path="incidents"
              element={
                admin ? (
                  <IncidentPage
                    {...shared}
                    search={search}
                    setSearch={setSearch}
                  />
                ) : (
                  <Denied />
                )
              }
            />
            <Route
              path="ai"
              element={admin ? <AIStudio {...shared} /> : <Denied />}
            />
            <Route
              path="approvals"
              element={admin ? <Approvals {...shared} /> : <Denied />}
            />
            <Route
              path="demo"
              element={
                admin ? (
                  <DemoControl {...shared} simulate={simulate} reset={reset} />
                ) : (
                  <Denied />
                )
              }
            />
            <Route
              path="audit"
              element={admin ? <AuditPage query={audit} /> : <Denied />}
            />
            <Route
              path="users"
              element={admin && mode === "demo" ? <AccountsPage /> : <Denied />}
            />
            <Route
              path="alerts"
              element={
                <Alerts
                  query={notifications}
                  markRead={markRead}
                  onSelect={(id) => {
                    const i = incidents.data?.items.find((i) => i.id === id);
                    if (i) setSelected(i);
                  }}
                />
              }
            />
            <Route
              path="activity"
              element={
                <IncidentPage
                  {...shared}
                  search={search}
                  setSearch={setSearch}
                />
              }
            />
            <Route
              path="settings"
              element={
                <Profile notify={notify} theme={theme} setTheme={setTheme} />
              }
            />
            <Route
              path="*"
              element={
                <Empty
                  title="Page not found"
                  description="Choose a page from the workspace navigation."
                />
              }
            />
          </Routes>
          <footer className="workspace-footer">
            <span>
              <ShieldCheck size={13} />
              © 2026 · Developed by Akula Syam Sunder
            </span>
            <span>All times in your device timezone · synthetic data</span>
          </footer>
        </main>
      </div>
      {selected && (
        <IncidentDetail
          key={selected.id}
          incident={
            incidents.data?.items.find((i) => i.id === selected.id) || selected
          }
          admin={admin}
          onClose={() => setSelected(null)}
          notify={notify}
        />
      )}{" "}
      {notificationsOpen && (
        <Modal
          title="Notification center"
          onClose={() => setNotificationsOpen(false)}
        >
          <Alerts
            query={notifications}
            compact
            markRead={markRead}
            onSelect={(id) => {
              setNotificationsOpen(false);
              const i = incidents.data?.items.find((i) => i.id === id);
              if (i) setSelected(i);
            }}
          />
        </Modal>
      )}
      {toast && (
        <div
          className={`toast ${toast.type}`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          {toast.type === "error" ? (
            <AlertTriangle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>{toast.text}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
function Overview({
  metrics,
  incidents,
  model,
  pending,
  admin,
  onSelect,
  navigate,
}) {
  const [range, setRange] = useState("60"),
    [feature, setFeature] = useState("request_rate");
  const current = metrics.data?.current;
  const unusual =
    current &&
    Object.entries(model.data?.baseline || {}).some(
      ([key, [min, max]]) => current[key] < min || current[key] > max,
    );
  const attention = pending.length > 0 || unusual;
  return (
    <>
      <PageHeading
        eyebrow={
          admin ? "YOUR ENVIRONMENT, AT A GLANCE" : "YOUR PERSONAL SECURITY HUB"
        }
        title={admin ? "Security overview" : "Your security, at a glance"}
        description={
          admin
            ? "A clear view of your application. Stay ahead of the unusual."
            : "Understand service health and the alerts relevant to you."
        }
      >
        <span className="date-pill">
          <Clock3 size={14} />
          {new Date().toLocaleDateString([], {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
        {admin && (
          <Link className="button" to="/app/demo">
            <FlaskConical size={16} />
            Run a scenario
          </Link>
        )}
      </PageHeading>
      <div className={`health-banner ${attention ? "attention" : ""}`}>
        <span className="health-icon">
          {attention ? <ShieldAlert size={24} /> : <ShieldCheck size={24} />}
        </span>
        <div>
          <h2>
            {pending.length
              ? `${pending.length} incident${pending.length > 1 ? "s" : ""} ${admin ? "awaiting your attention" : "being reviewed"}`
              : unusual
                ? "Unusual readings remain in the simulator"
                : "Your environment is at baseline"}
          </h2>
          <p>
            {pending.length
              ? "Review the findings, understand the impact, and choose a simulated response."
              : unusual
                ? "A response was denied or other unusual readings remain. An administrator can reset the simulation."
                : "Synthetic services are operating within expected ranges. Monitoring is ready."}
          </p>
        </div>
        <Badge tone={attention ? "medium" : "teal"}>
          <span className="live-dot" />
          {attention ? "Review needed" : "Monitoring active"}
        </Badge>
      </div>
      <QueryView query={metrics}>
        {(data) => (
          <>
            <div className="metric-grid">
              <MetricCard
                label="Request throughput"
                value={number(data.current?.request_rate)}
                unit="req/s"
                icon={Network}
                detail="Reference range: 40–115 req/s"
              />
              <MetricCard
                label="Response latency"
                value={number(data.current?.latency_ms)}
                unit="ms"
                icon={Clock3}
                detail="Reference range: 70–205 ms"
                tone="blue"
              />
              <MetricCard
                label="Error rate"
                value={number(data.current?.error_rate)}
                unit="%"
                icon={ShieldAlert}
                detail="Reference range: 0–3%"
                tone="purple"
              />
              <MetricCard
                label="Failed logins"
                value={number(data.current?.failed_logins)}
                unit="/ min"
                icon={KeyRound}
                detail="Reference range: 0–7 per minute"
                tone="amber"
              />
            </div>
            <div className="overview-grid">
              <Panel
                title="Application activity"
                subtitle="Synthetic readings · baseline reference shown as a dashed line"
                className="activity-panel"
                action={
                  <select
                    aria-label="Chart time range"
                    value={range}
                    onChange={(e) => setRange(e.target.value)}
                  >
                    <option value="15">Last 15 readings</option>
                    <option value="30">Last 30 readings</option>
                    <option value="60">Last 60 readings</option>
                  </select>
                }
              >
                <div className="chart-toolbar">
                  <div className="segmented">
                    <button
                      className={feature === "request_rate" ? "selected" : ""}
                      onClick={() => setFeature("request_rate")}
                    >
                      Throughput
                    </button>
                    <button
                      className={feature === "latency_ms" ? "selected" : ""}
                      onClick={() => setFeature("latency_ms")}
                    >
                      Latency
                    </button>
                  </div>
                  <span className="small muted">
                    <span className="legend-dot" />
                    Observed readings
                  </span>
                </div>
                <TrendChart
                  items={data.items.slice(-Number(range))}
                  feature={feature}
                />
                <div className="chart-footer">
                  <span>
                    <Radio size={13} />
                    Polling every 5 seconds
                  </span>
                  <span>
                    Last reading{" "}
                    {current?.timestamp ? timeLabel(current.timestamp) : "—"}
                  </span>
                </div>
              </Panel>
              <Panel
                title="Detection engine"
                subtitle="Genuine ML, transparent context"
                className="engine-panel"
                action={
                  <span className="engine-icon">
                    <Sparkles size={20} />
                  </span>
                }
              >
                <div className="engine-orbit" aria-hidden="true">
                  <div>
                    <Sparkles size={30} />
                  </div>
                  <span className="orbit-dot" />
                </div>
                <div className="engine-copy">
                  <Badge tone={model.isError ? "medium" : "teal"}>
                    {model.isError
                      ? "MODEL UNAVAILABLE"
                      : model.isPending
                        ? "CONNECTING"
                        : "MODEL READY"}
                  </Badge>
                  <h3>Isolation Forest</h3>
                  <p className="muted">
                    Finds unusual combinations across four application metrics.
                  </p>
                </div>
                <div className="engine-stats">
                  <div>
                    <span>Inputs</span>
                    <strong>4 features</strong>
                  </div>
                  <div>
                    <span>Data source</span>
                    <strong>Synthetic</strong>
                  </div>
                  <div>
                    <span>Response</span>
                    <strong>Human review</strong>
                  </div>
                </div>
                {admin && (
                  <Link className="panel-link" to="/app/ai">
                    Explore the model <ArrowUpRight size={16} />
                  </Link>
                )}
              </Panel>
            </div>
          </>
        )}
      </QueryView>
      <div className="overview-grid lower-grid">
        <Panel
          title={admin ? "Recent incidents" : "Your incidents"}
          subtitle="Traceable findings, ready for investigation"
          action={
            <Link
              className="text-link"
              to={admin ? "/app/incidents" : "/app/activity"}
            >
              View all <ArrowRight size={14} />
            </Link>
          }
        >
          <QueryView query={incidents}>
            {(data) => (
              <IncidentsTable
                items={data.items.slice(0, 4)}
                onSelect={onSelect}
              />
            )}
          </QueryView>
        </Panel>
        <Panel title="Response queue" subtitle="Decisions stay with you">
          <div className="queue-number">
            {pending.length.toString().padStart(2, "0")}
            <span>awaiting review</span>
          </div>
          <div className="queue-track">
            <span style={{ width: pending.length ? "60%" : "0%" }} />
          </div>
          <p className="muted small">
            {pending.length
              ? "Recommendations include impact, risk and rollback context."
              : "No pending responses. Explore a scenario to see the complete workflow."}
          </p>
          <Link
            className="button secondary full"
            to={admin ? "/app/approvals" : "/app/alerts"}
          >
            {admin ? "Open approval center" : "View personal alerts"}
            <ArrowRight size={15} />
          </Link>
        </Panel>
      </div>
      <div className="insight-strip">
        <span className="insight-icon">
          <Eye size={19} />
        </span>
        <div>
          <strong>Predictions, with perspective.</strong>
          <p>
            Unusual activity is a signal to investigate. It is not proof of a
            cyberattack.
          </p>
        </div>
        {admin && (
          <Link to="/app/ai">
            <ArrowUpRight size={19} />
            <span className="sr-only">Understand model predictions</span>
          </Link>
        )}
      </div>
    </>
  );
}
function IncidentPage({ incidents, onSelect, search, setSearch, admin }) {
  const [severity, setSeverity] = useState("all"),
    [status, setStatus] = useState("all");
  return (
    <>
      <PageHeading
        title={admin ? "Incident workspace" : "My activity"}
        description="Follow each finding from first signal to final decision."
      />
      <Panel>
        <div className="filter-bar">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search incidents"
              placeholder="Search incidents or scenario…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="all">All severities</option>
            {["high", "medium", "low"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            {["pending", "resolved", "denied"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <QueryView query={incidents}>
          {(data) => (
            <IncidentsTable
              items={data.items.filter(
                (i) =>
                  (i.title + " " + i.scenario + " " + i.id)
                    .toLowerCase()
                    .includes(search.toLowerCase()) &&
                  (severity === "all" ||
                    i.severity.toLowerCase() === severity) &&
                  (status === "all" || i.status === status),
              )}
              onSelect={onSelect}
            />
          )}
        </QueryView>
      </Panel>
    </>
  );
}
function IncidentDetail({ incident, admin, onClose, notify }) {
  const client = useQueryClient();
  const [decision, setDecision] = useState(null),
    [reason, setReason] = useState("");
  const retryInFlight = useRef(false);
  const incidentPath = "/incidents/" + incident.id;
  function refreshIncident(updated) {
    client.setQueryData(["incidents"], (current) => {
      const items = current?.items ?? [];
      return {
        ...current,
        items: items.some((item) => item.id === updated.id)
          ? items.map((item) => (item.id === updated.id ? updated : item))
          : [updated, ...items],
      };
    });
    client.invalidateQueries();
  }
  const reverify = useMutation({
    mutationFn: () => get(incidentPath + "/reverify"),
  });
  const retry = useMutation({
    mutationFn: (review) =>
      post(incidentPath + "/request-approval", {
        reading_id: review.reading.id,
        denial_id: review.denial_id,
      }),
    onSuccess: ({ incident: updated }) => {
      refreshIncident(updated);
      notify("A new approval is pending for this incident.");
    },
    onError: () => {
      reverify.reset();
      client.invalidateQueries({ queryKey: ["incidents"] });
    },
    onSettled: () => {
      retryInFlight.current = false;
    },
  });
  const action = useMutation({
    mutationFn: () =>
      post("/actions", {
        incident_id: incident.id,
        decision: decision.value,
        reason: reason.trim(),
        ...(decision.approvalId && { approval_id: decision.approvalId }),
      }),
    onSuccess: ({ incident: updated }) => {
      refreshIncident(updated);
      reverify.reset();
      retry.reset();
      setDecision(null);
      notify("Decision recorded. The audit trail has been updated.");
    },
    onError: (e) => notify(messageOf(e), "error"),
  });
  const pending = incident.status === "pending";
  const canReverify = admin && incident.status === "denied";
  const review = reverify.data;
  const checking = reverify.isPending || retry.isPending;
  function requestApproval() {
    if (retryInFlight.current || review?.status !== "active") return;
    retryInFlight.current = true;
    retry.mutate(review);
  }
  function beginDecision(value) {
    setReason("");
    setDecision({ value, approvalId: incident.pending_approval_id });
  }
  return (
    <Modal title="Incident investigation" onClose={onClose}>
      <div className="incident-detail">
        <div className="detail-title">
          <Badge tone={incident.severity.toLowerCase()}>
            {incident.severity} severity · rule-derived
          </Badge>
          <Badge tone={incident.status === "resolved" ? "teal" : ""}>
            {incident.status}
          </Badge>
          <h3>{incident.title}</h3>
          <p className="muted small">
            {dateLabel(incident.timestamp)} ·{" "}
            <span className="mono">{incident.id.slice(0, 12)}</span>
          </p>
        </div>
        <div className="model-finding">
          <Sparkles size={21} />
          <div>
            <strong>
              Model prediction: {incident.prediction?.prediction || "anomaly"}
            </strong>
            <p>
              Decision score:{" "}
              <span className="mono">
                {Number(incident.prediction?.raw_score ?? 0).toFixed(4)}
              </span>{" "}
              · negative indicates unusual activity.
            </p>
          </div>
        </div>
        <h4>Observed vs expected</h4>
        <p className="muted small">
          Descriptive deviations, not causal explanations or model feature
          attributions.
        </p>
        <div className="deviation-list">
          {(incident.prediction?.deviations || []).map((d) => (
            <div key={d.feature}>
              <span>{featureNames[d.feature] || d.feature}</span>
              <strong>{number(d.observed)}</strong>
              <small className="muted">
                Expected {number(d.expected_min)}–{number(d.expected_max)}
              </small>
            </div>
          ))}
        </div>
        <div className="recommendation">
          <h4>Recommended simulated response</h4>
          <p>{incident.recommendation}</p>
          <dl>
            <dt>Expected impact</dt>
            <dd>{incident.impact}</dd>
            <dt>Risk</dt>
            <dd>{incident.risk}</dd>
            <dt>Rollback</dt>
            <dd>{incident.rollback}</dd>
          </dl>
        </div>
        <div className="detail-timeline">
          <h4>Incident timeline</h4>
          <p>
            <span className="live-dot" />
            {dateLabel(incident.timestamp)} — Synthetic scenario detected
          </p>
          <p>
            <span className="timeline-dot" />
            Current state: {incident.status}
          </p>
        </div>
        {canReverify && (
          <section className="recommendation" aria-label="Incident re-verification">
            <h4>Recheck the simulator</h4>
            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                disabled={checking}
                onClick={() => {
                  retry.reset();
                  reverify.mutate();
                }}
              >
                {reverify.isPending ? "Checking…" : "Re-verify Incident"}
              </button>
              {review?.status === "active" && (
                <button
                  type="button"
                  className="button"
                  disabled={checking}
                  onClick={requestApproval}
                >
                  {retry.isPending ? "Requesting…" : "Request Approval Again"}
                </button>
              )}
            </div>
            {(reverify.error || retry.error) && (
              <p role="alert" className="form-error">{messageOf(reverify.error || retry.error)}</p>
            )}
            {review && (
              <div role="status">
                <strong>{{
                  active: "Issue still active",
                  normal: "No action needed",
                  unavailable: "No fresh reading available",
                }[review.status]}</strong>
                <p className="small muted">Checked at {new Date(review.checked_at).toLocaleString()}</p>
                {review.reading && (
                  <>
                    <p className="small muted">
                      Latest reading at {new Date(review.reading.timestamp).toLocaleString()}
                    </p>
                    <dl>
                      {Object.entries(featureNames).map(([key, label]) => (
                        <Fragment key={key}>
                          <dt>{label}</dt>
                          <dd>{number(review.reading[key])}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </>
                )}
              </div>
            )}
          </section>
        )}
        {admin && pending && !decision && (
          <div className="modal-actions">
            <button
              className="button secondary"
              onClick={() => beginDecision("denied")}
            >
              Deny response
            </button>
            <button className="button" onClick={() => beginDecision("approved")}>
              <Check size={16} />
              Review approval
            </button>
          </div>
        )}
        {admin && pending && decision && (
          <form
            className="decision-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!action.isPending) action.mutate();
            }}
          >
            <h4>
              {decision.value === "approved"
                ? "Confirm simulated approval"
                : "Confirm denial"}
            </h4>
            <p className="muted small">
              This decision changes demonstration data only and records your
              identity in the audit log.
            </p>
            <label>
              Decision reason
              <textarea
                required
                minLength={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Record your reasoning for the audit trail"
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setDecision(null)}
              >
                Cancel
              </button>
              <button
                className="button"
                disabled={action.isPending || reason.trim().length < 3}
              >
                {action.isPending
                  ? "Recording…"
                  : decision.value === "approved"
                    ? "Confirm approval"
                    : "Confirm denial"}
              </button>
            </div>
          </form>
        )}
        <p className="small muted disclaimer">
          <FlaskConical size={14} />
          Synthetic observation. This is not confirmation of a cyberattack.
        </p>
      </div>
    </Modal>
  );
}
function Approvals({ pending, onSelect }) {
  return (
    <>
      <PageHeading
        title="Approval center"
        description="Thoughtful responses begin with a deliberate decision."
      />
      <div className="approval-summary">
        <ShieldCheck size={22} />
        <span>
          <strong>{pending.length} recommendations awaiting review</strong>
          <br />
          <span className="muted small">
            Every decision is authorized server-side and added to the audit
            trail.
          </span>
        </span>
      </div>
      {pending.length ? (
        <div className="approval-grid">
          {pending.map((i) => (
            <Panel
              key={i.id}
              title={i.title}
              action={
                <Badge tone={i.severity.toLowerCase()}>{i.severity}</Badge>
              }
            >
              <p className="muted">{i.recommendation}</p>
              <div className="approval-meta">
                <span>IMPACT</span>
                <p>{i.impact}</p>
                <span>ROLLBACK</span>
                <p>{i.rollback}</p>
              </div>
              <button className="button full" onClick={() => onSelect(i)}>
                Review recommendation <ArrowRight size={16} />
              </button>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <Empty
            title="Your response queue is clear"
            description="New anomaly findings will arrive here for your review."
          >
            <Link className="button secondary" to="/app/demo">
              Explore a scenario <ArrowRight size={15} />
            </Link>
          </Empty>
        </Panel>
      )}
    </>
  );
}
function DemoControl({ simulate, reset }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const scenarios = [
    [
      "traffic_spike",
      Network,
      "Traffic spike",
      "A sudden jump in request volume. See how the model responds to unusual demand.",
      "920 req/s",
      "Apply a simulated rate limit",
    ],
    [
      "slow_endpoint",
      Clock3,
      "Slow endpoint",
      "High latency and rising errors. Explore a service degradation pattern.",
      "1,850 ms",
      "Acknowledge and investigate",
    ],
    [
      "failed_logins",
      KeyRound,
      "Failed-login surge",
      "A burst of failed authentication attempts. Investigate a transparent rule and model signal.",
      "110 / min",
      "Simulate account protection",
    ],
  ];
  return (
    <>
      <PageHeading
        title="Demo control center"
        description="Create a signal. Follow the finding. Own the response."
      />
      <div className="demo-notice">
        <FlaskConical size={22} />
        <div>
          <strong>A safe space to investigate</strong>
          <p>
            Scenarios generate synthetic application readings and run the real
            Python model. Responses change simulation state only.
          </p>
        </div>
        <Badge tone="teal">CONTROLLED ENVIRONMENT</Badge>
      </div>
      <div className="scenario-grid">
        {scenarios.map(([id, Icon, title, desc, value, response], idx) => (
          <Panel key={id} className="scenario-card">
            <div className="scenario-top">
              <span className={"scenario-icon scenario-" + idx}>
                <Icon size={23} />
              </span>
              <span className="mono muted small">SCENARIO / 0{idx + 1}</span>
            </div>
            <h2>{title}</h2>
            <p className="muted scenario-description">{desc}</p>
            <div className="scenario-reading">
              <span className="eyebrow">INJECTED READING</span>
              <strong>{value}</strong>
            </div>
            <p className="scenario-response">
              <ShieldCheck size={16} />
              {response}
            </p>
            <button
              className="button secondary full"
              disabled={simulate.isPending}
              onClick={() => simulate.mutate(id)}
            >
              <Play size={15} />
              {simulate.isPending
                ? "Running analysis…"
                : "Run " + title.toLowerCase()}
            </button>
          </Panel>
        ))}
      </div>
      <Panel
        title="Return to a clean baseline"
        subtitle="Reset metrics and resolve pending demo incidents. Decisions and audit history are retained."
        action={
          <button
            className="button secondary"
            disabled={reset.isPending}
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={15} />
            Reset simulation
          </button>
        }
      >
        <div className="baseline-grid">
          <span>
            <strong>75</strong>req/s
          </span>
          <span>
            <strong>130</strong>ms latency
          </span>
          <span>
            <strong>1%</strong>errors
          </span>
          <span>
            <strong>2</strong>failed logins / min
          </span>
        </div>
      </Panel>
      {confirmReset && (
        <Modal
          title="Reset the simulation?"
          onClose={() => setConfirmReset(false)}
        >
          <p className="muted">
            This restores baseline readings and resolves pending demo incidents.
            The audit trail and past decisions remain available.
          </p>
          <div className="modal-actions">
            <button
              className="button secondary"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </button>
            <button
              className="button"
              onClick={() => {
                reset.mutate();
                setConfirmReset(false);
              }}
            >
              Reset simulation
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function AIStudio({ model, incidents, onSelect, notify }) {
  const [values, setValues] = useState({
    request_rate: 75,
    latency_ms: 130,
    error_rate: 1,
    failed_logins: 2,
  });
  const [result, setResult] = useState(null);
  const predict = useMutation({
    mutationFn: () => post("/predict", values),
    onSuccess: setResult,
    onError: (e) => notify(messageOf(e), "error"),
  });
  return (
    <>
      <PageHeading
        title="AI incident studio"
        description="A closer look at the model behind every finding."
      />
      <QueryView query={model}>
        {(data) => (
          <div className="studio-grid">
            <Panel
              title="Isolation Forest"
              subtitle="Unsupervised anomaly detection"
              action={<Badge tone="teal">REAL MODEL</Badge>}
            >
              <p className="muted">
                Trained on reproducible normal-like synthetic metrics. The model
                flags unusual combinations; independent rules determine severity
                and recommendations.
              </p>
              <div className="model-facts">
                <div>
                  <span>Input dimensions</span>
                  <strong>4 metrics</strong>
                </div>
                <div>
                  <span>Decision boundary</span>
                  <strong>0.0000</strong>
                </div>
                <div>
                  <span>Score direction</span>
                  <strong>Negative = unusual</strong>
                </div>
              </div>
              <h3>Held-out synthetic evaluation</h3>
              <div className="validation-metrics">
                {Object.entries(data.validation || {})
                  .filter(
                    ([k, v]) =>
                      [
                        "precision",
                        "recall",
                        "false_positive_rate",
                        "false_alert_rate",
                      ].includes(k) && typeof v === "number",
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <strong>{(v * 100).toFixed(1)}%</strong>
                      <span>{k.replaceAll("_", " ")}</span>
                    </div>
                  ))}
              </div>
              <details>
                <summary>View full validation record</summary>
                <pre className="json-record">
                  {JSON.stringify(data.validation, null, 2)}
                </pre>
              </details>
              <p className="disclaimer muted small">
                These results describe held-out synthetic scenarios only. They
                do not measure production attack detection.
              </p>
            </Panel>
            <Panel
              title="Try a prediction"
              subtitle="Bounded inputs · actual Python inference"
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  predict.mutate();
                }}
                className="prediction-form"
              >
                {Object.entries(featureNames).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min="0"
                      max={
                        key === "error_rate"
                          ? 100
                          : key === "latency_ms"
                            ? 300000
                            : 1000000
                      }
                      step={key === "failed_logins" ? 1 : "any"}
                      required
                      value={values[key]}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          [key]:
                            e.target.value === "" ? "" : Number(e.target.value),
                        })
                      }
                    />
                  </label>
                ))}
                <button className="button full" disabled={predict.isPending}>
                  {predict.isPending ? "Analyzing…" : "Run model inference"}
                  <Sparkles size={16} />
                </button>
              </form>
              {result && (
                <div role="status" className="prediction-result">
                  <Badge
                    tone={result.prediction === "anomaly" ? "medium" : "teal"}
                  >
                    {result.prediction}
                  </Badge>
                  <p>
                    Decision score{" "}
                    <strong>{Number(result.raw_score).toFixed(4)}</strong>
                  </p>
                  <p className="small muted">{result.recommendation}</p>
                </div>
              )}
            </Panel>
          </div>
        )}
      </QueryView>
      <Panel
        title="Findings to explore"
        subtitle="Open an incident to compare observations against reference ranges."
      >
        <IncidentsTable
          items={incidents.data?.items || []}
          onSelect={onSelect}
        />
      </Panel>
    </>
  );
}
function AuditPage({ query }) {
  const [search, setSearch] = useState(""),
    [event, setEvent] = useState("all");
  const items = (query.data?.items || []).filter(
    (i) =>
      (i.event_type + " " + i.actor_id + " " + JSON.stringify(i.details))
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (event === "all" || i.event_type === event),
  );
  function exportCsv() {
    const escape = (v) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@\-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const text = [
      ["timestamp", "event", "actor", "details"],
      ...items.map((i) => [
        i.timestamp,
        i.event_type,
        i.actor_id,
        JSON.stringify(i.details),
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "sentriova-audit.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <PageHeading
        title="Audit trail"
        description="An accountable record of every simulated operation."
      >
        <button
          className="button secondary"
          disabled={!items.length}
          onClick={exportCsv}
        >
          <Download size={16} />
          Export CSV
        </button>
      </PageHeading>
      <Panel>
        <div className="filter-bar">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search audit events"
              placeholder="Search events, actors or details…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter audit event"
            value={event}
            onChange={(e) => setEvent(e.target.value)}
          >
            <option value="all">All event types</option>
            {[
              ...new Set((query.data?.items || []).map((i) => i.event_type)),
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <QueryView query={query}>
          {() =>
            items.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Actor</th>
                      <th>Timestamp</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <span className="audit-event">
                            <ScrollText size={15} />
                            {i.event_type.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="mono small">{i.actor_id}</td>
                        <td className="muted small">
                          {dateLabel(i.timestamp)}
                        </td>
                        <td>
                          <details>
                            <summary>Inspect record</summary>
                            <pre className="json-record">
                              {JSON.stringify(i.details, null, 2)}
                            </pre>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                title="No matching events"
                description="Simulation runs and response decisions appear here."
              />
            )
          }
        </QueryView>
      </Panel>
    </>
  );
}
function Alerts({ query, markRead, onSelect, compact = false }) {
  return (
    <>
      {!compact && (
        <PageHeading
          title="My alerts"
          description="Updates relevant to your account, all in one place."
        />
      )}
      <QueryView query={query}>
        {(data) =>
          data.items.length ? (
            <div className="alerts-list">
              {data.items.map((n) => (
                <article
                  className={`alert-item ${n.read ? "read" : ""}`}
                  key={n.id}
                >
                  <span className="alert-icon">
                    <ShieldAlert size={19} />
                  </span>
                  <div>
                    <div className="alert-item-title">
                      <h3>{n.title}</h3>
                      {!n.read && <Badge tone="teal">NEW</Badge>}
                    </div>
                    <p className="muted">{n.message}</p>
                    <time className="muted small">
                      {dateLabel(n.timestamp)}
                    </time>
                    <div className="alert-actions">
                      <button
                        className="text-button"
                        onClick={() => onSelect(n.incident_id)}
                      >
                        View incident <ArrowRight size={14} />
                      </button>
                      {!n.read && (
                        <button
                          className="text-button"
                          disabled={markRead.isPending}
                          onClick={() => markRead.mutate(n.id)}
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="You’re all caught up"
              description="Your personal notifications will appear here."
            />
          )
        }
      </QueryView>
    </>
  );
}
function Profile({ notify, theme, setTheme }) {
  const { user, setUser, mode } = useAuth();
  const [name, setName] = useState(user.name);
  const save = useMutation({
    mutationFn: () => patch("/me", { name: name.trim() }),
    onSuccess: (profile) => {
      setUser(profile);
      notify("Your profile has been saved.");
    },
    onError: (e) => notify(messageOf(e), "error"),
  });
  return (
    <>
      <PageHeading
        title="Workspace settings"
        description="Your profile, preferences, and access information."
      />
      <div className="settings-grid">
        <Panel
          title="Personal profile"
          subtitle="Update the name shown throughout your workspace."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <label>
              Display name
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Email address
              <input readOnly value={user.email || "Local demo identity"} />
            </label>
            <div className="settings-role">
              <span className="muted">Assigned role</span>
              <Badge tone="teal">{user.role}</Badge>
            </div>
            <p className="muted small">
              Roles can only be changed through a trusted administrator process.
            </p>
            <button
              className="button"
              disabled={save.isPending || name.trim().length < 2}
            >
              {save.isPending ? "Saving…" : "Save profile"}
              <Check size={15} />
            </button>
          </form>
        </Panel>
        <div className="settings-right">
          <Panel
            title="Appearance"
            subtitle="Choose the view that works for you."
          >
            <div className="theme-choices">
              <button
                className={`theme-choice ${theme === "dark" ? "chosen" : ""}`}
                onClick={() => setTheme("dark")}
              >
                <Moon size={22} />
                <strong>Dark</strong>
                <span className="muted small">Focused operations</span>
              </button>
              <button
                className={`theme-choice ${theme === "light" ? "chosen" : ""}`}
                onClick={() => setTheme("light")}
              >
                <Sun size={22} />
                <strong>Light</strong>
                <span className="muted small">Clear perspective</span>
              </button>
            </div>
          </Panel>
          <Panel title="Access & environment">
            <dl className="access-list">
              <dt>Identity</dt>
              <dd>
                {mode === "demo"
                  ? "Simulated local account"
                  : "Supabase verified session"}
              </dd>
              <dt>Monitoring</dt>
              <dd>Synthetic demonstration</dd>
              <dt>Responses</dt>
              <dd>Simulated, human-approved</dd>
              <dt>Authorization</dt>
              <dd>Checked by the Python API</dd>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}
function Denied() {
  return (
    <Panel>
      <Empty
        title="This view requires administrator access"
        description="Your user account can access only its permitted records."
      >
        <Link className="button secondary" to="/app">
          Return to your overview
        </Link>
      </Empty>
    </Panel>
  );
}
