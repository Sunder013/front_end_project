# Hosted Sentriova preview

The Windows release works offline. Use this guide when you want a public URL with hosted sign-in and data that survives a backend restart. The hosted app uses the same synthetic monitoring and incident simulator. Connecting live telemetry is a separate integration.

## Configure identity and storage

Follow [cloud setup](cloud-setup.md) to apply the Supabase migration, configure asymmetric signing and email delivery, and provision separate test User and Admin accounts. The backend uses the publishable key and each user's session token. Keep database and SMTP credentials out of Git and frontend variables.

## Deploy the Python API

1. Import the source repository as a Render Blueprint using the root `render.yaml`. The blueprint selects **Free**, Python 3.14.4, and `/api/ready`. Use a new service name if the example name is already taken.
2. Supply `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the intended Vercel HTTPS origin in `CORS_ORIGINS`. If you do not yet know the frontend URL, use `https://sentriova-preview.invalid` temporarily and replace it in step 3 below. Keep `DEMO_MODE=false`.
3. Open `https://<api-host>/api/ready`. It should return `{"status":"ready"}`. This verifies that the API started and its required settings are present. Supabase connectivity and real email are checked separately.

## Deploy the React frontend

1. Import the same repository as a Vite project in Vercel with **Root Directory** set to `frontend`, build command `npm run build`, and output directory `dist`. Select the free Hobby plan for personal use. The checked-in `vercel.json` handles direct navigation to sign-in and dashboard routes.
2. Set `VITE_API_URL=https://<api-host>/api`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY`. Leave `VITE_OFFLINE_WORKSPACE` unset. Deploy the frontend using the default build mode.
3. Add the actual frontend HTTPS origin to the API's `CORS_ORIGINS` and to Supabase's Site URL. Add the exact `/login` and `/reset` URLs to the allowed redirects. If showing two separate accounts, configure `SIMULATION_ASSIGNEE_ID` on the API with the verified test User's Auth UUID.

## Verify before sharing

Use [the cloud acceptance checklist](cloud-setup.md#5-acceptance-evidence-before-cloud-release) for real signup, OTP, password recovery, role isolation, persistent audit history, and cross-device access. Check that a local demo login or signup returns HTTP 404 in the hosted API. Use test accounts and sample data for the preview.

The free Render service can sleep between visits. Supabase Free can also pause a project with low activity. A mail provider may impose delivery limits or require a verified sender. Check the terms before enabling billing. No domain purchase is needed for the hosting providers' default URLs.

- [Render Free limits](https://render.com/docs/free)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)
