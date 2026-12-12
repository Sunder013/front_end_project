# Learn the project by tracing one event

Start the local app using the root README. Open the browser's Network panel and FastAPI's `/docs` page. Use synthetic demo data only for these exercises.

## A simulation button, end to end

1. A React button records which scenario you chose. Component state handles the pending button and dialog; it is temporary UI state.
2. The frontend service sends an authenticated HTTP POST to `/api/simulate`. Axios carries the request; TanStack Query caches server responses and refreshes affected views after success.
3. FastAPI validates the JSON with Pydantic. Authentication verifies the session; authorization checks the server's trusted role. Hiding the button cannot replace this check.
4. The scenario generator produces bounded synthetic metrics. IsolationForest scores those numbers using a trained model. A model prediction is evidence of unusual metrics, not proof of an attack.
5. The incident service stores the observation, recommendation and notification. In cloud mode database policies and guarded operations add a second permission boundary.
6. JSON returns to React. The incident, metrics chart and notification center refresh from that same server data. They should not invent separate numbers.
7. An Admin reviews and confirms an approval or denial. The backend checks that the incident is still pending and records the decision and actor in an atomic operation. Approval changes only the simulator.

## React concepts in this application

| Concept | What to look for |
| --- | --- |
| Components | Reused cards, badges, form fields and navigation |
| Props | Data and callbacks passed from a page to a child |
| State | Dialog open/closed, input value, selected filter |
| Effects | Subscription cleanup and changes caused by an external system |
| Context | Current identity/session shared across related routes |
| Router | URL selects a page; route guards improve UX |
| Query cache | One consistent copy of server state with loading/error/retry behavior |

A controlled input takes its displayed value from React state and updates it in an `onChange` handler. A successful mutation must refresh related queries; changing only button text would leave stale incident and chart data.

## Identity is different from permission

Supabase handles password storage, email verification and real sessions. The browser sends its access token to FastAPI. FastAPI validates authenticity, expiry, issuer and audience and retrieves a trusted profile role. PostgreSQL RLS limits which records a database caller can access. The default role is User; signup metadata cannot make an Admin.

The local demo uses clearly labelled demonstration identities and local persistence. It is useful for learning the workflow without accounts, but it is not real OTP registration. Do not enable this mode on a public deployment.

## The ML result

The four inputs are request rate, latency, error rate and failed-login rate. A fixed random seed makes the synthetic training set reproducible. IsolationForest learns patterns in normal-like examples; inference compares a reading with that learned pattern. Separate rules explain severity and recommended investigation. Observed-versus-normal comparisons describe changes; they are not exact feature attributions or causal explanations.

Held-out samples are generated separately from training data. Precision measures the share of flagged examples that are labelled anomalies; recall measures the share of labelled anomalies that were flagged. A false-alert rate measures how often normal samples are flagged. These results describe the chosen synthetic dataset only. Different traffic patterns can behave differently.

## A debugging exercise

Choose a backend test that rejects a User's admin request. First read why it expects HTTP 403. Temporarily change that expectation in your own learning branch, run the single test and inspect the failure, then restore it. A failing assertion is a useful signal; it should not be silenced by removing authorization.

## Practice in order

1. Rebuild a metric card yourself using props and semantic HTML.
2. Add an incident search filter and explain which state belongs in the browser.
3. Trace one network request and explain every field returned by the API.
4. Add a bounded synthetic scenario and a corresponding API test.
5. Write a test for a User denied access to an Admin operation.
6. Explain in one minute why an anomaly is not a confirmed cyberattack.

Read `docs/architecture.md`, `backend/CONTRACT.md` and the migration after following the request once in the debugger. Read the QA report before making claims about what has actually been verified.

From `frontend`, run `npm.cmd run test:db` to execute the exact migration and SQL isolation tests in an ephemeral PostgreSQL database. The local suite has passed, including cross-user denials, role self-elevation denial, Admin decisions and rollback. Its Auth identity is a test fixture; it does not test real email delivery or a hosted Supabase account. Compare `docs/rls-local.json` with the separate cloud acceptance checklist to understand the boundary.
