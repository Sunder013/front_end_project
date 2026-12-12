# Development progress

## Denied response retry and dashboard animation

- Added an admin re-verification panel with the latest simulator reading, check time and distinct active, recovered and unavailable outcomes. Readings older than five minutes cannot start a retry.
- Added a fresh pending approval on the same incident. SQLite and PostgreSQL reject duplicates and stale decisions while retaining the original denial and auditing the new request.
- Animated the shared Detection engine dot with a six-second clockwise orbit and a static reduced-motion mode. Kept the existing artwork and constrained chart tooltips during viewport changes.
- Added API, database and browser tests for the incident flow and the two dashboards. The new Supabase migration was exercised locally in PGlite.

## Windows release handoff

- Added connection status and retry to sign-in and registration, including a distinct message when the local API is unavailable.
- Kept the muted video loop and added pause/play plus support for the browser's reduced-motion preference.
- Handled Ctrl+C in the launcher and closed the SQLite connection during shutdown. Added safe migration instructions for existing local accounts and audit history.
- Switched the standalone Windows launcher to the selector event loop after reproducing a shutdown stall when a browser reset a connection.
- Added reproducible Windows packaging and a hosted setup guide. The Render blueprint explicitly selects the free API tier and checks configuration readiness. Live cloud acceptance requires provider access.
- Latest local checks include 23 Python tests, 11 React tests, 3 browser journeys, 48 responsive/accessibility checks, both Vite build modes, and the exact PostgreSQL migration and RLS suite in PGlite. Earlier captured results and screenshots below document the previous release's audit runs.

## Source and authority

Both supplied PDFs were read completely. The requirements are the 11-page OTP/Auth plan; the 17-page playbook supplies execution and verification details. The user additionally authorized continuing through independent phases without per-feature review. Cloud acceptance gates remain explicit.

## Completed implementation

1. **Foundation:** dedicated repository; React/Vite; shared UI primitives; responsive navigation; dark/light design tokens; lazy console route; semantic forms and native modal dialogs.
2. **Authentication code:** Supabase registration, email OTP entry, resend cooldown, login/logout, refresh, recovery, profiles; secure default User role in migration. Local demo identities are separate and clearly labeled. **Real SMTP/inbox verification is pending external setup.**
3. **Console:** Admin overview, incidents, AI studio, approvals, scenarios, audit/search/export, settings; restricted User overview, own activity, own alerts and profile.
4. **Python and ML:** actual IsolationForest fit/inference; reproducible synthetic evaluation; schemas; durable local persistence; cloud user-token adapter. API and cryptographic authorization tests pass.
5. **Incident workflow:** deduplicated scenarios, notifications/unread state, human reasoned approval/denial, atomic replay rejection, persistent audit, reset retaining history.
6. **Delivery preparation:** account setup instructions, API contract, migration, SQL isolation tests, demo script and code-learning guide; local Git history maintained.

## Observed issues fixed

- Initial registry access failed in one runtime; available development runtime completed downloads.
- Windows Application Control rejected the initially selected native Rollup/Pydantic modules. Official Rollup WebAssembly and a compatible pinned Pydantic release solved this without modifying OS protections.
- Real model testing found a one-feature traffic spike could escape the initial detector. Transparent max/mean baseline-deviation features improved the same IsolationForest; all required scenarios now classify as anomaly.
- A denied incident could leave unusual metrics while the banner said baseline. The banner now evaluates observed ranges separately from the pending-approval count.
- Profile updates in cloud mode now preserve the verified email returned to the UI.
- Automated scans found and fixed light-button contrast, off-screen table-label overflow and color-only auth links. All 62 measured page/theme/viewport combinations now pass overflow and axe checks.
- The exact database migration and isolation tests now execute successfully in local PostgreSQL/PGlite with fixture Auth; hosted Supabase acceptance remains separate.

## Remaining release gates

- Supabase project access, asymmetric signing configuration, migration execution and real database isolation checks.
- Custom SMTP configuration, actual authorized inbox OTP delivery, wrong/expired-code and recovery verification.
- Trusted verified Admin provisioning and optional test-User assignment for two-device demo.
- Authorized cloud deployment, redirects/CORS configuration and an actual phone/cross-device test.
- GitHub remote selection/creation and synchronization. Local commits and an exported history are available.

No spending, real external notifications, live security-policy changes or public deployment occurred. Model routing remains controlled by the host; no unsupported switch or guaranteed router is claimed.

## Local release verification

Production build and locked-install dry run pass. Final evidence records 19 backend, 10 React and 3 browser tests passing; exact local PostgreSQL migration/RLS assertions passing; 62 page/theme/viewport checks without detected accessibility violations or horizontal overflow; production landing Lighthouse 99/100/100/100; zero known npm advisories and no known credential-pattern findings. Actual screenshots and an incident-flow GIF accompany the source. See `qa.md` for the exact scope and remaining cloud gates.
