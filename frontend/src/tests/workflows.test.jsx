// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthPage } from "../pages/Auth";
import Workspace from "../pages/Workspace";
import { ErrorState } from "../components/ui";
const mocks = vi.hoisted(() => ({
  auth: {
    user: null,
    mode: "demo",
    login: vi.fn(),
    demoLogin: vi.fn(),
    registerLocal: vi.fn(),
    retryService: vi.fn(),
    hydrate: vi.fn(),
    logout: vi.fn(),
    setUser: vi.fn(),
  },
  post: vi.fn(),
  get: vi.fn(),
  verifyOtp: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
}));
vi.mock("../services/auth", () => ({
  useAuth: () => mocks.auth,
  supabase: {
    auth: {
      verifyOtp: mocks.verifyOtp,
      signUp: mocks.signUp,
      resend: mocks.resend,
    },
  },
}));
vi.mock("../services/api", () => ({
  get: mocks.get,
  post: mocks.post,
  patch: vi.fn(),
  messageOf: (e) => e.message,
}));
vi.mock("recharts", () => ({
  ResponsiveContainer: () => null,
  AreaChart: () => null,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
}));
const incident = {
  id: "22222222-2222-2222-2222-222222222222",
  timestamp: "2026-11-10T10:00:00Z",
  scenario: "traffic_spike",
  title: "Unusual traffic surge",
  severity: "high",
  status: "pending",
  prediction: { prediction: "anomaly", raw_score: -0.12, deviations: [] },
  recommendation: "Apply simulated rate limit",
  impact: "Simulator only",
  risk: "Low",
  rollback: "Reset simulation",
};
function mount(ui, route = "/login") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        {route.startsWith("/app") ? (
          <Routes>
            <Route path="/app/*" element={ui} />
          </Routes>
        ) : (
          ui
        )}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.user = null;
  mocks.auth.service = { mode: "supabase", configured: true };
  mocks.get.mockImplementation((path) =>
    Promise.resolve(
      path === "/metrics"
        ? { items: [], current: {} }
        : path === "/model"
          ? { validation: {} }
          : { items: path === "/incidents" ? [incident] : [] },
    ),
  );
  mocks.post.mockResolvedValue({
    incident: { ...incident, status: "resolved" },
  });
});
describe("identity forms", () => {
  it("rejects an incomplete OTP without calling verification", async () => {
    mount(<AuthPage view="verify" />);
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "sam@example.com",
    );
    await userEvent.type(screen.getByLabelText("Verification code"), "12");
    await userEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Verification code")).toBeInvalid();
  });
  it("uses Supabase email verification and reports wrong-code errors", async () => {
    mocks.verifyOtp.mockResolvedValue({
      error: new Error("Token has expired or is invalid"),
    });
    mount(<AuthPage view="verify" />);
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "sam@example.com",
    );
    await userEvent.type(screen.getByLabelText("Verification code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("expired");
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      email: "sam@example.com",
      token: "123456",
      type: "email",
    });
  });
  it("public registration never submits role metadata", async () => {
    mocks.signUp.mockResolvedValue({
      error: new Error("Test inbox unavailable"),
    });
    mount(<AuthPage view="register" />);
    await userEvent.type(screen.getByLabelText("Full name"), "Sam");
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "sam@example.com",
    );
    await userEvent.type(
      screen.getByLabelText("Password"),
      "strong-password-123",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create account" }),
    );
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalled());
    const sent = mocks.signUp.mock.calls[0][0];
    expect(sent.options.data).toEqual({ name: "Sam" });
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
  });
  it("distinguishes demo identity from real verification", () => {
    mocks.auth.service = { mode: "demo", quick_login: true };
    mount(<AuthPage />);
    expect(screen.getByText(/No email verification/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Explore as Admin" }),
    ).toBeInTheDocument();
  });
  it("shows the connection failure and lets users retry from registration", async () => {
    mocks.auth.service = { mode: "offline" };
    mount(<AuthPage view="register" />);
    expect(screen.getByRole("status")).toHaveTextContent("service is unavailable");
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Retry connection" }));
    expect(mocks.auth.retryService).toHaveBeenCalledOnce();
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});
describe("role-aware workflow", () => {
  it("does not render admin links for a user", async () => {
    mocks.auth.user = { id: "u", name: "Sam", role: "user" };
    mount(<Workspace />, "/app");
    expect(
      screen.queryByRole("link", { name: "Demo Control" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Audit Log" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Alerts" })).toBeInTheDocument();
  });
  it("denies direct user navigation to admin route", () => {
    mocks.auth.user = { id: "u", name: "Sam", role: "user" };
    mount(<Workspace />, "/app/audit");
    expect(
      screen.getByText("This view requires administrator access"),
    ).toBeInTheDocument();
  });
  it.each(["approved", "denied"])(
    "requires confirmation and audit reason for %s",
    async (decision) => {
      mocks.auth.user = { id: "a", name: "Admin", role: "admin" };
      mount(<Workspace />, "/app/incidents");
      await userEvent.click(
        await screen.findByRole("button", {
          name: "Open Unusual traffic surge",
        }),
      );
      await userEvent.click(
        screen.getByRole("button", {
          name: decision === "approved" ? "Review approval" : "Deny response",
        }),
      );
      expect(
        screen.getByRole("button", {
          name: decision === "approved" ? "Confirm approval" : "Confirm denial",
        }),
      ).toBeDisabled();
      await userEvent.type(
        screen.getByLabelText("Decision reason"),
        "Reviewed synthetic signal",
      );
      await userEvent.click(
        screen.getByRole("button", {
          name: decision === "approved" ? "Confirm approval" : "Confirm denial",
        }),
      );
      await waitFor(() =>
        expect(mocks.post).toHaveBeenCalledWith("/actions", {
          incident_id: incident.id,
          decision,
          reason: "Reviewed synthetic signal",
        }),
      );
    },
  );
  it("renders retryable backend failures", async () => {
    mocks.auth.user = { id: "a", name: "Admin", role: "admin" };
    mocks.get.mockRejectedValue(new Error("API unavailable"));
    mount(<Workspace />, "/app/incidents");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API unavailable",
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  it("offers retry action without masking failure", () => {
    const retry = vi.fn();
    mount(<ErrorState error="Offline" retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
