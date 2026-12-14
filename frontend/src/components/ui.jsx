// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import { useEffect, useRef } from "react";
import {
  X,
  ShieldCheck,
  ArrowUpRight,
  Inbox,
  RefreshCw,
  AlertCircle,
  ChevronRight,
} from "lucide-react";
export function Brand({ small = false }) {
  return (
    <span className="brand">
      <span className="brand-icon">
        <ShieldCheck size={22} />
      </span>
      {!small && (
        <span>
          sentriova<span className="brand-ai">AI</span>
        </span>
      )}
    </span>
  );
}
export const Badge = ({ children, tone = "" }) => (
  <span className={`badge ${tone}`}>{children}</span>
);
export function PageHeading({
  eyebrow = "SECURITY WORKSPACE",
  title,
  description,
  children,
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}
export function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Empty({
  title = "All quiet here",
  description = "New activity will appear here.",
  children,
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Inbox size={26} />
      </span>
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="skeleton-grid">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton" />
      ))}
      <span className="sr-only">Loading monitoring data…</span>
    </div>
  );
}
export function ErrorState({ error, retry }) {
  return (
    <div role="alert" className="error-state">
      <AlertCircle />
      <div>
        <h3>We couldn’t load this view</h3>
        <p>{error}</p>
      </div>
      {retry && (
        <button className="button secondary" onClick={retry}>
          <RefreshCw size={15} />
          Retry
        </button>
      )}
    </div>
  );
}
export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="modal-top">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export const MetricCard = ({
  label,
  value,
  unit,
  icon: Icon,
  detail,
  tone = "teal",
}) => (
  <section className="metric-card">
    <div className="metric-label">
      <span>{label}</span>
      <span className={`metric-icon ${tone}`}>
        <Icon size={17} />
      </span>
    </div>
    <div className="metric-value">
      {value}
      <span>{unit}</span>
    </div>
    <p className="small muted">{detail}</p>
  </section>
);
export function IncidentsTable({ items, onSelect }) {
  if (!items.length)
    return (
      <Empty
        title="No incidents to investigate"
        description="Your synthetic environment is at baseline. Run a scenario to explore detection."
      />
    );
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Incident</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Detected</th>
            <th>
              <span className="sr-only">Open incident</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>
                <button className="table-link" onClick={() => onSelect(i)}>
                  <span
                    className={`severity-dot ${i.severity?.toLowerCase()}`}
                  />
                  <span>
                    {i.title}
                    <small className="muted mono">{i.id.slice(0, 12)}</small>
                  </span>
                </button>
              </td>
              <td>
                <Badge tone={i.severity?.toLowerCase()}>{i.severity}</Badge>
              </td>
              <td>
                <Badge tone={i.status === "resolved" ? "teal" : ""}>
                  {i.status.replaceAll("_", " ")}
                </Badge>
              </td>
              <td className="muted small">
                {new Date(i.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </td>
              <td>
                <button
                  className="icon-button"
                  aria-label={`Open ${i.title}`}
                  onClick={() => onSelect(i)}
                >
                  <ChevronRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function LinkArrow() {
  return <ArrowUpRight size={16} />;
}
