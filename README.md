# Amar Campus

Amar Campus is a campus community web app for verified students in Bangladesh. It
uses Supabase for authentication and campus data, and Firebase Hosting for the
production frontend.

## Run locally

Requirements: Node.js and npm.

```sh
npm install
npm run dev
```

To check the frontend:

```sh
npm run build
npx tsc --noEmit
```

## Supabase setup

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's URL and publishable key. Never put a service-role key in the browser app.
3. Apply `supabase/migrations/20261228150000_phase1_schema.sql` to the intended Supabase project using the Supabase SQL Editor or Supabase CLI.
4. Configure active pilot universities and their allowed student email domains before enabling verification.

The migration creates the Phase 1 tables, storage buckets, and row-level access policies. It deliberately does not seed universities or user data. Review and test it in a non-production project before applying it to a live project.

## Firebase Hosting

The Vite production build is configured for Firebase Hosting in `firebase.json`;
`.firebaserc` selects the `campusbd` Firebase project. Hosting serves `dist`,
uses the SPA fallback for client-side routes, and applies cache headers to
hashed JS/CSS assets. The production build must have the Supabase variables set
because the browser app cannot function without them.

1. Copy `.env.example` to `.env.production.local` and set the real Supabase URL
   and publishable key. This file is ignored by Git; never use a service-role key.
2. Authenticate the Firebase CLI with an account that has Hosting access to
   project `campusbd`.
3. Run `npm run deploy:firebase` from the project root.

The deployment serves `https://campusbd.web.app`. Supabase Auth must allow that
origin as a redirect URL. Google Tag Manager is loaded through the configured
container in `index.html`; configure and publish the desired GA4 tag in GTM.
Google Search Console verification is provided through both the HTML meta tag
and `public/googlec61001ae56256580.html`.

## Scope notes

- Assignment-partner posts are for collaborative study, not paid completion of coursework.
- Dating-style matching, events/clubs, cross-campus access, mobile apps, and payments are outside the current Phase 1 scope.
- The nested TanStack/Convex route under `components/sec/components/` is legacy scaffolding and is not the active root Vite entry point.
