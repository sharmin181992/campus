# Amar Campus authentication configuration

This project uses Supabase Auth email OTP / magic-link authentication. The browser client must only receive the Supabase project URL and publishable (anon) key. Never put a service-role key in Vite variables or browser code.

## Supabase Auth settings

Set the production Site URL to:

`https://lead-your-campus.web.app`

Add these redirect URLs to the Supabase Auth URL allow list:

- `https://lead-your-campus.web.app`
- `https://lead-your-campus.web.app/**`
- The exact localhost URL used for local development, such as `http://localhost:5173`

Do not use a wildcard for unrelated production domains.

## Email template

The sign-in screen accepts either a magic link or a six-digit email OTP. In Supabase Dashboard → Authentication → Email Templates, configure the Magic Link template to include both a confirmation link and the token, for example:

```html
<h2>Sign in to Amar Campus</h2>
<p>Use this one-time code in Amar Campus:</p>
<h1>{{ .Token }}</h1>
<p>Or open this secure sign-in link:</p>
<p><a href="{{ .ConfirmationURL }}">Sign in to Amar Campus</a></p>
<p>If you did not request this email, you can ignore it.</p>
```

The template is required for the six-digit code UI. If the template only includes the confirmation URL, the magic-link route still works but the numeric code will not be present.

## Required production checks

1. Enable email confirmations in Supabase Auth.
2. Configure a verified sending domain and suitable SMTP provider before public launch.
3. Set a reasonable OTP expiry and rate limits; do not disable abuse protection.
4. Confirm the production redirect URL is allow-listed.
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the hosting build environment.
6. Never expose `SUPABASE_SERVICE_ROLE_KEY` or database passwords to the client.
7. Test new account creation, returning-user sign-in, expired/incorrect OTP, resend, sign-out, and session restoration in a real browser.

## Student onboarding and authorization

Email authentication proves control of an email address; it does not prove current student status or adult eligibility. Campus access must remain gated by the separate university verification workflow and database RLS policies. Do not infer student eligibility from a successful login.

University email verification requests must use the same email address as the confirmed Supabase Auth account and a domain configured for the selected active university. Student-ID documents must remain in the private `student-verification` storage bucket.

## Account recovery and deletion

The current product uses passwordless email authentication, so there is no password-reset flow. Users who lose access to their email must recover that mailbox through their email provider. Before public launch, add an authenticated account-deletion request flow backed by a trusted server-side function; never expose a service-role key or let the browser directly delete arbitrary Auth users.
