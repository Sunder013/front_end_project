# Implementation decisions

Source: both Sentriova-named PDFs, read in full on 2026-11-10. Their internal PulseGuard title is explicitly a working title; use Sentriova AI consistently.

- React + Vite JavaScript, Router, CSS variables, Recharts, Lucide, Axios and TanStack Query follow the specified stack. Node 24.20.0 and Python 3.14.4 were present.
- One FastAPI service runs a seeded IsolationForest over synthetic metrics. Predictions are not attack confirmation. Severity and recommendations use separate descriptive rules.
- Supabase handles real identity and PostgreSQL persistence; public signup cannot select a role. Server checks and database RLS enforce permission boundaries.
- Explicit loopback-only local demo is available without cloud accounts. Its issued sessions are demonstration identities, never real registration or email verification. No automatic fallback after an authentication failure.
- Cloud credentials, SMTP delivery, deployed RLS checks, external repository sync and public release require account setup. Implement independent local phases while these gates remain blocked, per the user's request to continue without unnecessary interruptions.
- All remediation is simulated; no real security control changes. No paid LLM is needed.
- Existing available team execution is used for bounded backend/database work. No model switch is claimed; no unsupported automatic router is promised.
