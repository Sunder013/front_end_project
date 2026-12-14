// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./services/auth";
import { Landing, AuthPage } from "./pages/Auth";
import { Loading } from "./components/ui";
const Workspace = lazy(() => import("./pages/Workspace"));
function Protected() {
  const { user, loading } = useAuth();
  return loading ? (
    <main className="fatal">
      <Loading />
    </main>
  ) : user ? (
    <Suspense
      fallback={
        <main className="fatal">
          <Loading />
        </main>
      }
    >
      <Workspace />
    </Suspense>
  ) : (
    <Navigate to="/login" replace />
  );
}
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      {["login", "register", "verify", "forgot", "reset"].map((view) => (
        <Route
          key={view}
          path={"/" + view}
          element={<AuthPage view={view} />}
        />
      ))}
      <Route path="/app/*" element={<Protected />} />
      <Route
        path="*"
        element={
          <main className="fatal">
            <h1>Page not found</h1>
            <p>This route doesn’t belong to the workspace.</p>
            <a className="button" href="/">
              Back to home
            </a>
          </main>
        }
      />
    </Routes>
  );
}
