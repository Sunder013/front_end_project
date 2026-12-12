# Backend verification

2026-11-10; Python 3.14.4 on Windows. See requirements.lock.txt for installed versions.

- `python -m compileall -q app tests`: passed.
- `python -m pytest tests/test_model.py -q`: **5 passed in 2.91s**.
- Final full API/model/auth suite: **19 passed in 10.18s**, exit 0. Evidence: pytest-results.txt and pytest-results.xml. Breakdown: 8 API workflow tests, 5 real-model tests, 6 production authentication tests.
- One dependency warning: Starlette TestClient/httpx compatibility has a future deprecation; current pinned httpx 0.28.1 works. It is not a test failure.
- Actual detector inference: baseline normal; traffic spike, slow endpoint and failed-login surge classified anomaly.
- Held-out synthetic evaluation: 950 samples, confusion matrix [[489,11],[0,450]], precision 97.61%, recall 100%, false-alert rate 2.2%. These are synthetic scenario measurements, including explicit failed-login rule, and do not indicate real-world attack detection performance. Full measured output: model-validation.json.

The production authentication tests use actual RSA-signed JWTs and real cryptographic signature verification. Only external JWKS retrieval and Auth provider HTTP responses are mocked. Tests reject tampered signatures, incorrect issuer/audience, expired tokens, unconfirmed accounts and privilege claims in editable metadata; require a protected database profile role; and handle signing-key provider outages as retryable 503 responses. A profile-update regression test verifies the confirmed email remains present.

API tests exercise local signed/expired/forged sessions, user/admin denial, cross-owner incident and notification isolation, schema validation, scenario deduplication, atomic approve/replay denial, audit actor and history retention. All response actions affect the simulator only.

An initial Windows Application Control incompatibility with the latest pydantic_core prevented collection. Resolved by using the official compatible pydantic==2.12.4 / pydantic_core==2.41.5 packages and pinning the dependency. No operating-system security policy was changed. Full tests above ran after the compatibility fix.

Live Supabase OTP delivery, hosted persistence, migration/RLS execution and cross-device sessions require configured cloud accounts and remain unverified here. Mocked provider tests do not claim live integration acceptance.
