# Sentriova AI

## Run this source checkout on Windows

Install Python 3.14 and Node.js 24. From the repository root, run these commands in Command Prompt.

```bat
py -3.14 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock.txt
cd frontend
npm ci
set VITE_OFFLINE_WORKSPACE=true
npm run build
cd ..
Start_Sentriova.cmd
```

The demo uses simulated traffic. Local accounts and administrator credentials are generated on your machine. The bundled runtime and prebuilt frontend mentioned in the Windows release instructions are excluded from Git.


For the bundled Windows presentation edition, extract the ZIP and double-click `Start_Sentriova.cmd`. See [START_HERE.txt](START_HERE.txt) for local registration and administrator sign-in. A sample email can register without SMTP and the resulting account appears in **Users** for administrators.

A React security operations console with Python anomaly detection, incident investigation, human-reviewed simulated responses and an audit trail. Built from the two supplied project plans. Their internal PulseGuard name was a working title; this implementation uses Sentriova.

**Monitoring data is synthetic. Responses only change the simulator. Predictions are not confirmation of an attack.**

## Run on Windows

Prerequisites: Node 22.12+ (Node 24 tested), Python 3.14 (tested), Git. Install dependencies from their official registries.

In PowerShell, open this project folder:

```powershell
cd frontend
npm.cmd ci
cd ../backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.lock.txt
```

Start the local API in terminal 1:

```powershell
cd backend
$env:DEMO_MODE = 'true'
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

Start React in terminal 2:

```powershell
cd frontend
npm.cmd run dev
```

Open **http://127.0.0.1:5173**. Select **Create an account** to register a local User. Run `Open_Admin_Login.cmd` from the project root for the generated administrator credentials. Use a separate browser to keep both roles open. Local sessions expire after two hours and on API restart unless `DEMO_JWT_SECRET` is set securely in `backend/.env`. The local API does not send verification emails.

To build the one-window presentation app from source, run `npm.cmd run build -- --mode mentor` from `frontend`, then run `Start_Sentriova.cmd` from the project root. For a portable ZIP, follow [Windows packaging](docs/windows-release.md).

The API is deliberately bound to loopback. Do not expose demo mode on a public host. `--no-proxy-headers` prevents forwarded headers from turning a remote request into apparent loopback access.

On Linux/macOS, use `.venv/bin/python` and `export DEMO_MODE=true`; npm scripts are the same.

## What works

- Responsive dark/light React console: overview, incidents, AI studio, approvals, demo controls, audit and profile.
- Actual Axios requests to FastAPI, query caching, five-second polling, loading/error/retry states, notification bell, unread states and in-app toasts.
- Reproducible traffic spike, slow endpoint and failed-login scenarios. Pending scenarios deduplicate. Approval/denial requires a reason; replay returns 409. Reset preserves history.
- Genuine scikit-learn IsolationForest, four input metrics and two transparent derived deviation features, raw decision score, rule-derived severity, reference ranges and held-out synthetic validation.
- Durable local SQLite incident/decision/notification/audit data. Cloud adapter uses Supabase with the signed-in user's token and database RLS.
- Supabase signup, email-code verification, resend cooldown, password login/recovery, refresh and profile integration are implemented. **Actual cloud OTP delivery and deployed RLS need the setup below; they are not yet verified.**

## Enable real accounts

Follow [cloud-setup.md](docs/cloud-setup.md). Configure the two example environment files, apply the SQL migration to a development Supabase project, configure SMTP and allowed redirects, then provision a verified Admin using the documented trusted process. Never put a service-role key in React. New accounts are always User.

Set `DEMO_MODE=false` for cloud mode. FastAPI checks the JWT signature, issuer, audience, expiry, current confirmed email and database-owned profile role. The Supabase project must use asymmetric signing keys supported by its JWKS endpoint. Existing legacy HS256 projects must migrate through an authorized account owner.

## Verify

```powershell
cd backend
.venv\Scripts\python.exe -m pytest -q
cd ../frontend
npm.cmd test
npm.cmd run test:db
npm.cmd run build
# With both local servers running and Chrome installed:
npm.cmd run test:e2e
npm.cmd run audit:ui
npm.cmd run audit:pages
```

The exact migration and database isolation suite at `supabase/tests/rls.sql` pass locally through `npm.cmd run test:db` in PGlite PostgreSQL with fixture Auth identity and real database roles/RLS. See `docs/rls-local.json` for evidence. Hosted Supabase, PostgREST and real OTP remain separate live-service gates; local tests do not prove deployed RLS.

See [QA report](docs/qa.md), [progress](docs/progress.md), [five-minute demo](docs/demo.md), [architecture](docs/architecture.md), [API contract](backend/CONTRACT.md) and [learning guide](docs/learning-guide.md). FastAPI's interactive API reference is at http://127.0.0.1:8000/docs while running.

## Repository map

```text
frontend/src/components/    Reusable accessible UI
frontend/src/pages/         Auth journeys and console views
frontend/src/services/      Supabase session and Axios transport
frontend/src/tests/         Vitest + React Testing Library
frontend/e2e/               Playwright workflows
backend/app/               API, authorization, model and persistence
backend/tests/             Model, API and cryptographic authorization tests
supabase/migrations/       PostgreSQL schema, RLS and guarded RPCs
supabase/tests/            Executable database isolation checks
docs/                      Setup, evidence, learning and demo instructions
```

## Deployment and limits

The [hosting guide](docs/hosting.md) covers a personal preview with a Vercel React frontend, a Render Python service and Supabase for accounts and durable data. No provider account was changed, no public service was deployed and no paid plan was enabled. Hosted build, SMTP deliverability, live RLS and cross-device cloud sessions require acceptance checks with your own provider accounts.

This is a single shared synthetic monitoring workspace, not a multi-tenant production SIEM. There is no infrastructure telemetry collector, actual IP blocking, autonomous code editing or background push. SQLite is the local fallback; use the supplied Supabase migration for cloud durability. The local rate limiter is per-process, so public deployment should have an external rate limit at its ingress. Model performance is measured only on easy, held-out synthetic distributions and will not generalize as a claimed attack-detection rate.

The official Rollup WebAssembly package is used for Windows compatibility without disabling operating-system protections. Pydantic 2.12.4 is pinned because its compatible native wheel loaded successfully on this machine; the initially resolved newer wheel was rejected by Windows Application Control.

## Visual walkthrough

![Admin console](docs/screenshots/admin-1440-dark.png)

![Recorded local incident workflow](docs/demo-flow.gif)

The screenshots and GIF are actual local browser captures. `npm.cmd run capture:demo` regenerates four workflow frames; the optional `docs/create-demo-gif.py` tool combines them using Pillow. GitHub Actions CI is prepared for build, model/API, React, local RLS and browser checks; remote CI has not run because a GitHub remote has not been configured.
