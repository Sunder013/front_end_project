# Backend

Python 3.12+ (the development host has 3.14; the locked NumPy version requires 3.12+). From this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
.\.venv\Scripts\python -m pytest -q
```

`.env.example` enables the explicit **local simulator**. Its expiring demo sessions are separate from real Supabase authentication. Do not expose demo mode to a network, reverse proxy, tunnel or public host. Demo JWT secret is randomly generated at startup, so a restart requires signing into the demo again. SQLite history persists in `data/demo.sqlite`. Do not commit `.env` or data. Metrics, traffic, responses and actions are synthetic.

For cloud authentication set `DEMO_MODE=false`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, exact frontend `CORS_ORIGINS`; run the SQL migration in `../supabase` and configure email confirmation/SMTP. Use asymmetric Supabase JWT signing (ES256 or RS256); legacy HS256 signing deliberately fails closed. Every protected call verifies JWT signature, issuer, audience and expiry, then checks current Auth user/email confirmation and obtains role from a protected profile table. Database REST/RPC calls use the same caller JWT, so RLS applies. No service-role secret is needed by this API.

`/docs` contains OpenAPI. `CONTRACT.md` maps endpoints. Only an admin can create a simulation, decide or reset. Decisions are atomic and cannot be replayed. All remediation is simulator-only. Reset retains incident/audit history. User incident and notification responses are owner-filtered.

The model trains deterministically on 2,400 synthetic samples at startup. It does not load untrusted pickle files. `/api/model` reports the measured held-out confusion matrix, precision, recall and false-alert rate for 950 separately generated examples. No result is a real-world detection rate. A separate failed-login rule uses 25 failures/minute. Severity and recommendations are explicit rules; deviations are descriptive, not feature attributions. `raw_score < 0` indicates the ML outlier decision; the display score clips `0.5 - raw_score` to [0,1] and is not a probability.

Synthetic baseline readings are seeded, then changed only by scenario/approval/reset. Polling returns the latest stored readings; this is not production telemetry ingestion. Notifications remain in-app; no outbound email/push is sent by the simulator.

The process includes local loopback and Host restrictions in demo mode, an exact CORS/origin allowlist, a per-process mutation rate limit and no-store responses. For hosted deployment place production API behind HTTPS with provider rate limiting, bounded request bodies, logs with token redaction and scheduled data retention. This is a single-service learning project, not a production SOC platform.

For the two-device cloud demo, set SIMULATION_ASSIGNEE_ID to the verified test User UUID using trusted backend environment configuration. Simulation incidents will be assigned to that account (and visible to administrators), so the User can see only its own alerts. Without this setting, the initiating Admin owns the incident. This setting grants no role or privilege.

Model input transformation appends maximum and mean absolute standardized deviations from the known synthetic baseline to the four raw inputs, allowing the one IsolationForest to detect isolated feature surges. These are engineered detection inputs, not causal explanations. Observed evaluation for the installed lockfile is in model-validation.json; rerun tests after dependency updates.

