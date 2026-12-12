# Five-minute demonstration

## Reliable local demo

Start both servers using the README. Open one Chrome profile as local Admin and another as local User. Demo accounts are **simulated identities**. The ML and API calls are real.

1. **0:00–0:45 — Context.** Show the landing page, enter the console as Admin, point out synthetic-data labeling and baseline metrics. Use the chart range and throughput/latency controls.
2. **0:45–1:30 — Create a signal.** Open Demo Control, trigger Traffic spike. FastAPI runs IsolationForest, persists the incident and creates notifications. Review the raw score and observed request-rate change.
3. **1:30–2:20 — Investigate.** Close the dialog, open Incidents, search and reopen the finding. Explain that severity is rule-derived and deviations are descriptive, not causal proof.
4. **2:20–3:10 — Decide.** Open Approvals, review impact/risk/rollback. Choose Review approval, enter a reason, then Confirm approval. Observe resolved status and baseline reading. Export the audit CSV.
5. **3:10–4:00 — User permissions.** Switch to the User window. Show only relevant incident activity and alerts; mark a notification read. Opening `/app/demo` displays a denial. An API call with the User token also returns 403.
6. **4:00–5:00 — Repeatability and learning.** Run Slow endpoint, deny it with a reason, then reset. Show retained audit history, mobile layout and AI Studio's validation record. Explain synthetic-data limitations.

## Real-account presentation after cloud setup

Replace the opening local sign-in with real registration in an authorized test inbox, OTP delivery and verification. Use a separately provisioned verified Admin. Configure `SIMULATION_ASSIGNEE_ID` to the test User UUID. Do not say this gate passed until actual inbox delivery, invalid OTP, re-login, profile persistence, RLS isolation and cross-device session checks have run.

## Recovery

- API offline: show the explicit connection error and Retry. Restart the backend; if a demo token expired or the process secret changed, sign out and re-enter local demo.
- OTP delayed: use pre-verified User/Admin accounts; check SMTP limits and the authorized inbox's spam folder.
- A pending scenario already exists: open the existing deduplicated finding or reset before repeating. History remains available.
- Real phone: use an authorized HTTPS cloud preview. The loopback-only local identity mode intentionally cannot serve a phone on the LAN.
