# Real identity and cloud setup

Cloud setup is an account-dependent release gate. The local demo is a separate, explicitly labelled simulator; it does not send OTP or create real accounts. Do not publish with demo mode enabled.

## 1. Supabase and database

Create/select a Supabase project you own. Apply the files in `supabase/migrations/` in filename order in the development SQL editor, or link the Supabase CLI and push migrations. On an already configured database, apply only the new `202611110002_incident_reverification.sql` migration before deploying this backend. It keeps existing approval and denial records. No remote migration was applied during this update.

The migration creates application tables, creates default User profiles after Auth signup, enables RLS, limits profile edits to `name`, and provides guarded transactional RPCs. A role from editable signup metadata never grants Admin. Never disable RLS to fix a failing request.

Run `supabase/tests/rls.sql` against the development database as its administrative database role. It runs inside a transaction and rolls back test data. Successful execution, not the presence of the file, is proof of the tested database policies.

Run the same migrations and SQL test locally in PGlite PostgreSQL using fixture Auth identities and database roles/RLS. From `frontend`, run `npm.cmd run test:db`; results and source hashes are in `docs/rls-local.json`. Hosted Supabase, PostgREST, hosted concurrency and email delivery need a separate live check.

## 2. Email configuration

Enable email/password signup and email confirmation in Authentication settings. Configure custom SMTP with a sender identity you control. Enter credentials in Supabase's secure settings, never in frontend variables or Git. Confirm provider limits and cost before enabling billing.

In the **Confirm signup** template use the code variable:

```html
<h2>Verify your Sentriova AI account</h2>
<p>Your one-time verification code is:</p>
<p><strong>{{ .Token }}</strong></p>
<p>If you did not request this account, ignore this email.</p>
```

The application sends the entered code to `supabase.auth.verifyOtp({ email, token, type: 'email' })`. Verification happens on Supabase. A locally displayed success message alone is not evidence of delivery. Do not include codes in application logs, screenshots or a QA report.

As checked on 2026-11-10, Supabase documents that its default sender only accepts project-team recipients and has a very low sending limit. New free projects using that sender cannot customize templates; configuring custom SMTP permits template customization. Recheck the official pages before setup because provider rules can change:

- [SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp)
- [Template documentation](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Free template change](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)
- [OTP verification API](https://supabase.com/docs/reference/javascript/auth-verifyotp)

## 3. URLs and environment

For local development set Site URL to the actual frontend origin. Add the frontend password-reset URL to the redirect allowlist. Add each authorized HTTPS preview origin when deploying; avoid broad wildcards for production. Supabase must allow the exact redirect used by the application.

Copy the frontend `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_API_URL`. The publishable key is intentionally public; it does not bypass RLS. Never put a service-role, SMTP or database password into a variable prefixed `VITE_`.

Set the backend's Supabase URL and key variables using `backend/.env.example` and its documented configuration. Disable `DEMO_MODE` and use the intended explicit frontend origin for CORS. Configure the project's asymmetric signing keys/JWKS as supported by the backend. Keep any service-role credential on the server only.

For the two-device presentation, set backend `SIMULATION_ASSIGNEE_ID` to the exact Auth UUID of a verified, consenting test User whose profile exists. That User receives the assigned incidents and alerts. Without this setting cloud simulations belong to the initiating Admin; unrelated Users correctly see no incident. This is a trusted server configuration, never a public signup input. Restart the backend after changing it.

## 4. Provision the administrator

Register and verify the intended administrator as a normal User first. As project owner, find its exact Auth UUID in the Supabase dashboard, then use the trusted SQL editor:

```sql
-- Replace this UUID with the already verified account's actual Auth UUID.
update public.profiles
set role = 'admin'
where auth_user_id = '00000000-0000-0000-0000-000000000000';
```

Confirm exactly one intended row changed, then sign out and sign in again. Do not execute this sample unchanged. No public signup form, profile edit, metadata field, or User API request may assign Admin. Keep a preverified User and Admin for demonstration recovery.

## 5. Acceptance evidence before cloud release

Record PASS/FAIL and time for each item, without storing credentials or OTPs:

| Check | Required evidence |
| --- | --- |
| Registration | Authorized real inbox receives OTP and Supabase accepts it |
| Invalid code | Wrong and expired codes fail; resend cooldown is usable |
| Persistence | Sign out/in and refresh preserve the correct profile |
| Recovery | Email reset link opens the permitted app URL; password changes |
| Data isolation | User A cannot read/edit User B profile, alerts or assigned incidents |
| Privilege boundary | User cannot change role or invoke admin APIs/RPCs |
| Decision | Admin scenario produces inference, incident, notification and atomic audit |
| Cloud runtime | HTTPS frontend and Python API work with correct CORS and token expiry |
| Cross-device | Actual phone and laptop complete the appropriate role journeys |

Until these run with configured accounts, real email delivery, deployed RLS, hosted persistence and cross-device delivery remain **unverified**. No public preview or provider purchase is necessary to run the local simulator.

## 6. Deployment review

Build the frontend with the intended API URL and public Supabase configuration. Configure your static host to rewrite frontend routes to `index.html`. Deploy FastAPI to a compatible Python host using the backend's pinned dependencies, explicit allowed origin, secure secrets and durable Supabase persistence. Disable demo endpoints. Use HTTPS for both. Check free-tier sleep behavior and cold-start time before the demonstration. Obtain authorization before a public release, paid service or external test email.

Database security references: [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [function privileges](https://supabase.com/docs/guides/database/functions).
