# Architecture

Sentriova AI is a React-led security monitoring demonstration. Monitoring readings and responses are synthetic. Model inference is real; operational remediation is simulated. The two provided PDFs internally use the earlier working title PulseGuard; this implementation uses Sentriova consistently.

```mermaid
flowchart TD
    UI["React interface"] --> Auth["Supabase Auth"]
    UI --> API["FastAPI authorization"]
    API --> ML["IsolationForest inference"]
    API --> Store["Incident and audit storage"]
    Store --> PG["Supabase PostgreSQL + RLS"]
    Store --> Local["Explicit local demo SQLite"]
```

| Boundary | Responsibility |
| --- | --- |
| React/Vite | Pages, accessible forms, responsive layouts, view state |
| Router | Public/authenticated navigation and role-aware presentation |
| Axios and query cache | Authenticated HTTP, loading/error/retry and synchronized data |
| Supabase Auth | Real accounts, email OTP, password reset and session lifecycle |
| FastAPI | Schema validation, token verification, trusted permissions and API contracts |
| IsolationForest | Reproducible synthetic training, inference and held-out evaluation |
| Supabase PostgreSQL | Durable cloud profiles, incidents, approvals, metrics, notifications and audit |
| RLS and RPC checks | Cross-user isolation and trusted atomic mutations |
| SQLite demo | Local workflow without cloud identity; explicitly separated from real auth |

Cloud mode must fail closed when required identity/storage configuration is missing. It must never silently downgrade a failed real authentication attempt into a demo session. Secrets stay on the backend or in provider settings; only public Supabase configuration enters the browser bundle.

The incident lifecycle is `synthetic scenario → prediction → pending incident → notification → Admin review → approved/denied decision → audit`. A second decision against the same incident is rejected. Reset restores baseline metrics while preserving traceable history as described by the API. No action blocks an IP, changes a password policy or edits production infrastructure.

See `backend/CONTRACT.md` for exact payloads and endpoint permissions, `docs/cloud-setup.md` for deployment gates, and `docs/learning-guide.md` for a beginner walkthrough. Presence of a cloud adapter or migration is not evidence that a live Supabase integration has been exercised.

The exact migration and RLS test suite passed in local PGlite PostgreSQL with fixture Auth identity and PostgreSQL roles. See `docs/rls-local.json` for execution evidence and file hashes. This local policy test does not exercise hosted Supabase, PostgREST, SMTP or production concurrency; those remain separate cloud checks.
