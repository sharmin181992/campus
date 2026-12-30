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

## Campus Connect release gate

Campus Connect discovery is controlled by the private server-side row
`private.campus_connect_launch_control`. The migration
`20261230115015_campus_connect_global_launch_gate.sql` creates the row disabled
by default. Do not enable it while adult eligibility relies only on a checkbox
or other self-attestation.

While the switch is disabled:
- New opt-ins, discovery, likes and passes are rejected by database RPCs.
- Existing mutual matches and their private conversations remain available.
- Block, report and unmatch actions remain available.
- The private control table is not exposed to browser roles.

Only enable Campus Connect after an independent age-verification flow is
implemented, reviewed for privacy and abuse handling, and verified in real
signed-in multi-account tests. A privileged operator can then enable the
singleton row through the Supabase SQL editor:

```sql
UPDATE private.campus_connect_launch_control
SET enabled = true,
    updated_at = now(),
    reason = 'Independent adult-eligibility verification reviewed and approved.'
WHERE singleton IS TRUE;
```

To close discovery immediately, set `enabled = false` on that same row. Do not
change this flag from the public client or expose the private schema through
the Data API.
