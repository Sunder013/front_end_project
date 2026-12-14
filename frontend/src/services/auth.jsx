// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { createClient } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { get, post, setToken, messageOf } from "./api";
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const supabase = import.meta.env.VITE_OFFLINE_WORKSPACE !== "true" && url && key
  ? createClient(url, key)
  : null;
const AuthContext = createContext(null);

async function readService() {
  const health = await get("/health");
  if (!["demo", "supabase"].includes(health?.mode) || typeof health.configured !== "boolean") {
    throw new Error("The monitoring service did not return a valid status.");
  }
  return health;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [mode, setMode] = useState(null),
    [error, setError] = useState(""),
    [service, setService] = useState(null),
    [serviceAttempt, setServiceAttempt] = useState(0);
  const client = useQueryClient();
  function retryService() {
    setService(null);
    setServiceAttempt((attempt) => attempt + 1);
  }
  useEffect(() => {
    let active = true;
    readService().then(
      (health) => { if (active) setService(health); },
      () => { if (active) setService({ mode: "offline" }); },
    );
    return () => { active = false; };
  }, [serviceAttempt]);

  const hydrate = useCallback(async (token, kind) => {
    setToken(token);
    if (!token) {
      setUser(null);
      setMode(null);
      return;
    }
    const profile = await get("/me");
    setMode(kind);
    setUser(profile);
    setError("");
  }, []);
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const demo = sessionStorage.getItem("sentriova-demo");
        if (demo) {
          await hydrate(demo, "demo");
        } else if (supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          await hydrate(session?.access_token, "cloud");
        }
      } catch (error) {
        sessionStorage.removeItem("sentriova-demo");
        setToken(null);
        if (active) setError(messageOf(error));
      } finally {
        if (active) setLoading(false);
      }
    }
    boot();
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (sessionStorage.getItem("sentriova-demo")) return;
      setTimeout(() => {
        if (!active) return;
        client.clear();
        hydrate(session?.access_token, "cloud").catch(() => setUser(null));
      }, 0);
    });
    return () => {
      active = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, [hydrate, client]);
  async function openLocalSession(path, body) {
    const session = await post(path, body);
    client.clear();
    try {
      await hydrate(session.access_token, "demo");
      sessionStorage.setItem("sentriova-demo", session.access_token);
    } catch (error) {
      setToken(null);
      throw error;
    }
  }
  async function demoLogin(role) {
    await openLocalSession("/demo/session", { role });
  }
  async function registerLocal(name, email, password) {
    await openLocalSession("/demo/register", { name: name.trim(), email: email.trim(), password });
  }
  async function login(email, password) {
    let health;
    try {
      health = await readService();
    } catch (error) {
      setService({ mode: "offline" });
      throw error;
    }
    setService(health);
    if (health.mode === "demo") {
      await openLocalSession("/demo/login", { email: email.trim(), password });
      return;
    }
    if (!supabase || !health.configured)
      throw new Error(
        "Cloud sign-in needs the Supabase project URL and public key. For your local workspace, run Start_Sentriova.cmd.",
      );
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    sessionStorage.removeItem("sentriova-demo");
    client.clear();
    await hydrate(data.session.access_token, "cloud");
  }
  async function logout() {
    sessionStorage.removeItem("sentriova-demo");
    setToken(null);
    setUser(null);
    setMode(null);
    client.clear();
    if (supabase) await supabase.auth.signOut();
  }
  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        mode,
        error,
        login,
        demoLogin,
        registerLocal,
        service,
        retryService,
        logout,
        hydrate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
