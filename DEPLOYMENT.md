# Production deployment

The production site is deployed to Firebase Hosting for the `lead-your-campus` Firebase project.

## GitHub Actions secrets

Configure these as GitHub Actions repository secrets (or as secrets in the `production` environment used by the deployment workflow):

- `VITE_SUPABASE_URL`: the Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase publishable/anon client key. Never use a service-role key here.
- `FIREBASE_SERVICE_ACCOUNT_LEAD_YOUR_CAMPUS`: the complete JSON contents of a Google service-account key authorized to deploy Firebase Hosting for project `lead-your-campus`.

## Deploy

A push to `main` starts `.github/workflows/deploy-hosting.yml`. The workflow validates configuration, runs the TypeScript check and production build, then deploys Firebase Hosting. It can also be started manually from the Actions tab using **Deploy Firebase Hosting** and **Run workflow**.

Production URL: https://lead-your-campus.web.app/

Never commit service-account JSON or other private credentials to this repository.
