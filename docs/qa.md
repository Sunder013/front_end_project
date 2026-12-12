# Verification report

Verified on Windows with Node 24.20.0, Python 3.14.4 and installed Chrome. The Windows release rerun passed 23 Python tests, 11 React tests, 3 Playwright journeys and the exact local PostgreSQL RLS suite. The latest 48 responsive and accessibility checks found no horizontal overflow or axe violations. Playwright now checks that local mode redirects the cloud verification route to sign-in. The hosted verification form still has React tests for malformed and invalid codes.

The table retains the original evidence and identifies checks that need a hosted environment.

| Gate | Result | Evidence / boundary |
| --- | --- | --- |
| Production React build | PASS | `build-output.txt`; Vite production artifacts generated |
| React / Vitest + RTL | PASS — 10 tests | `vitest-results.json`; signup metadata, OTP validation, role views, decisions and errors |
| Python model/API/auth | PASS — 19 tests | `../backend/pytest-results.xml` and `.txt`; includes actual RSA signature checks with mocked external provider HTTP |
| Playwright journeys | PASS — 3 tests | `qa-playwright.json`; React → FastAPI → model/storage approval, User profile persistence/API denial, local OTP route redirect |
| Responsive overviews | PASS — 14 views | `qa-accessibility.json`; Admin/User at 360/390/768/1024/1440 dark, 390/1440 light; no horizontal overflow or detected WCAG A/AA axe violations |
| Other page layouts and accessibility | PASS — 48 views | `qa-pages.json`; Admin/User pages at 390/1440 in dark/light and all public/auth pages at 390/1440 dark; no overflow or detected WCAG A/AA axe violations |
| Local PostgreSQL RLS | PASS | `rls-local.json`; exact migration and isolation SQL in PGlite with fixture Auth identities; cross-user denial, self-elevation denial, guarded RPCs, approval/replay/audit and rollback |
| Lighthouse production landing | PASS — 99 / 100 / 100 / 100 | `lighthouse-landing.html` and `.json`; performance / accessibility / best practices / SEO, default mobile simulation on local built landing page |
| npm advisory audit | PASS — 0 reported vulnerabilities | `npm-audit.json`; registry advisory result at test time, not a comprehensive security assurance |
| Known credential-pattern scan | PASS | `secret-scan.json`; source plus Git history, limited known token/private-key signatures |
| Screenshots and demo | PASS | `screenshots/` and `demo-flow.gif`, actual local browser captures |
| Live Supabase / SMTP | PENDING | Needs project credentials/configuration and an authorized real inbox; real OTP has not been delivered by this build |
| Hosted RLS / PostgREST | PENDING | Local SQL assertions do not establish deployed Supabase configuration; rerun the supplied SQL in the actual development project |
| Physical mobile / cross-device cloud | PENDING | Desktop Chrome responsive viewports are tested; an actual phone/other browser engine is not claimed |
| Cloud release / remote GitHub CI | PENDING | Deployment configuration and CI are supplied; no account-backed public release or remote CI run occurred |

## Measured model behavior

One seeded IsolationForest is trained on 2,400 normal-like synthetic readings. Four inputs are augmented by transparent maximum and mean standardized baseline deviations. On 950 held-out synthetic examples, the combined ML/failed-login-rule detector produced confusion matrix `[[489,11],[0,450]]`, precision **97.61%**, recall **100%**, false-alert rate **2.2%**. This is not real-world attack detection accuracy. See `../backend/model-validation.json` for complete output and dataset boundaries.

## Issues found and fixed

- Tested inference initially missed a single-feature traffic spike; derived deviation features corrected the observed scenario failure.
- Native dependency compatibility: official Rollup WASM and pinned Pydantic 2.12.4 solved Windows Application Control loading failures without changing OS protections.
- A denied incident could leave abnormal readings while showing baseline; banner state now checks current metrics separately.
- Light primary buttons failed contrast; white text and darker hover color fixed the scan findings.
- Off-screen table labels caused six pixels of page overflow on mobile; a positioned scroll container contains those labels while retaining internal table scrolling.
- Auth links relied only on color; underlining now distinguishes them in surrounding text.
- Missing robots.txt caused the initial SEO deduction; a valid file is included.

## Limits of these checks

Automated accessibility scans do not replace testing with screen readers or users. Lighthouse performance applies to the landing page and local test conditions; it does not measure hosted API cold starts or every authenticated dashboard interaction. SQLite is a local single-process fallback, not a horizontally scaled database. JWT provider HTTP is mocked in cryptographic tests; live provider and inbox acceptance remain explicit release gates. One Starlette TestClient/httpx future-deprecation warning remains; tests pass with the locked versions.
