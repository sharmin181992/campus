# Amar Campus — product and engineering backlog

Status: planning backlog for the next development cycle. This document is not evidence that the listed features are already implemented. Validate each item against the current application and production data before implementation.

## Product objective

Build a secure, reliable, campus-exclusive student platform for Bangladesh private-university students. The platform should support academic collaboration, student life, useful campus services, and safe peer discovery. Keep the existing production backend and deployment target; do not introduce paid infrastructure without explicit approval.

## P0 — launch readiness, security, and correctness

- [ ] Verify production authentication end to end: signup, email confirmation, OTP/magic-link expiry and replay protection, login, logout, session refresh, password reset, and account recovery.
- [ ] Enable Supabase leaked-password protection in Authentication security settings and verify the setting.
- [ ] Complete university directory data: verified institution names, campuses, official domains, logo/branding, location, status, and reliable student-verification methods. Do not enable email-domain verification until each domain is independently verified.
- [ ] Complete student verification workflow: student ID/document upload, reviewer queue, approval/rejection reasons, re-submission, expiry/re-verification, audit trail, and secure private storage.
- [ ] Add account lifecycle controls: export personal data, deactivate/delete account, retention rules, consent withdrawal, and deletion of associated uploads.
- [ ] Audit RLS for every table and Storage bucket; test cross-user and cross-university access denial, admin boundaries, and service-role isolation.
- [ ] Add automated integration tests for authorization, profile ownership, campus tenancy, feed visibility, messaging membership, marketplace ownership, and report moderation.
- [ ] Add production error monitoring, structured logs, uptime checks, backup/restore procedure, and a documented incident response process.
- [ ] Verify deployment workflow, Firebase project identity, hosting headers/rewrites, environment validation, rollback procedure, and production smoke tests.
- [ ] Accessibility and responsive QA: keyboard navigation, screen-reader labels, contrast, loading/error/empty states, and small-screen layouts.

## P1 — student identity, profiles, and campus community

- [ ] Complete student profiles: university, campus, department, program, batch/intake, year/semester, interests, skills, languages, bio, profile image, privacy controls.
- [ ] Add profile completeness and editable visibility settings; avoid exposing student ID documents or private contact information.
- [ ] Campus membership and university switching rules, with verification and audit history.
- [ ] Student directory with campus/department/batch filters, safe search, pagination, and visibility preferences.
- [ ] Follow/connect requests, block, mute, restrict, and report flows with clear privacy behavior.
- [ ] Campus announcements and official/admin notices with role-based publishing and expiration.
- [ ] Events: create, discover, RSVP, capacity/waitlist, reminders, attendance, organizer tools, and reporting.
- [ ] Clubs and societies: verified organization pages, membership requests, roles, events, and moderation.
- [ ] Notifications center with read/unread state, preferences, quiet hours, and push/email delivery controls.

## P1 — academic collaboration

- [ ] Course and subject spaces organized by university, department, program, and semester.
- [ ] Study groups with membership approval, roles, schedules, pinned resources, and group discussion.
- [ ] Academic Q&A: tags, accepted answers, reputation safeguards, duplicate detection, and report/moderation.
- [ ] Notes and resource sharing with file type/size validation, malware scanning where supported, ownership, copyright reporting, and access control.
- [ ] Study partner matching by subject, schedule, campus, and learning goals; opt-in only.
- [ ] Tutoring marketplace: tutor profiles, subject/qualification verification, availability, booking, reviews, dispute/report handling.
- [ ] Assignment and exam planner with private deadlines, reminders, calendar views, and optional group sharing.
- [ ] Search across questions, courses, notes, groups, and events with relevance and privacy-aware indexing.

## P1 — Campus Connect (opt-in mutual matching)

- [ ] Restrict discovery to verified students at the same university and campus, subject to user-selected visibility.
- [ ] Adult eligibility gate and clear consent before enabling matching.
- [ ] Mutual-like matching only; never expose who liked a user before a mutual match.
- [ ] Messaging becomes available only after a mutual match; no unsolicited direct messages from the matching surface.
- [ ] Block, unmatch, report, pause/hide profile, delete match history, and safety escalation.
- [ ] Rate limits, abuse detection, anti-scraping controls, and moderation review.
- [ ] No precise location tracking; use broad campus context only when voluntarily shared.
- [ ] Explain data use, retention, and how to disable or delete matching data.

## P2 — student marketplace and opportunities

- [ ] Student marketplace listings for books, devices, accommodation, services, and student essentials, with category and campus filters.
- [ ] Listing creation/editing, images, availability, price, safe contact workflow, expiry, and seller controls.
- [ ] Report, moderation queue, prohibited-item rules, scam warnings, and repeat-abuse handling.
- [ ] Internship, job, scholarship, competition, and event opportunity board with verified publishers and expiry dates.
- [ ] Applications/bookmarks and deadline reminders; do not imply application submission unless integrated and confirmed.
- [ ] Student service/provider profiles with verification labels and transparent review policies.

## P2 — messaging and collaboration

- [ ] Reliable one-to-one and group messaging with membership/authorization checks.
- [ ] Attachments with private access, upload progress, retry/cancel, file validation, quotas, and deletion.
- [ ] Message replies, reactions, edits/deletes, pinning, search, read receipts, typing indicators, and notification preferences.
- [ ] Group roles, invite links with expiry/revocation, join approval, member removal, and moderation.
- [ ] Voice/video call feasibility and privacy review before implementation; graceful fallback and permission handling.
- [ ] Realtime reconnect, offline queue, duplicate-send prevention, and conflict handling.

## P2 — trust, safety, and moderation

- [ ] Central report pipeline for profiles, posts, comments, messages, listings, events, and groups.
- [ ] Moderator/admin console with triage, evidence access controls, decisions, reason codes, appeals, and audit logs.
- [ ] Community guidelines, prohibited content, spam prevention, rate limits, and abuse monitoring.
- [ ] User controls for block/mute, privacy, content preferences, and notification management.
- [ ] Age-appropriate design and safety review for all discovery and matching features.

## P3 — usability, performance, and growth

- [ ] Consistent visual system, responsive navigation, design tokens, reusable components, and polished mobile layouts.
- [ ] Onboarding checklist and contextual guidance without blocking core use.
- [ ] Global search, saved items, recently viewed content, and personalized but transparent feed controls.
- [ ] Feed ranking based on recency and declared academic/campus relevance; no pay-to-rank or opaque popularity boosts.
- [ ] Performance: route-level code splitting, image optimization, caching, pagination/infinite loading, query profiling, and Core Web Vitals.
- [ ] Low-bandwidth mode, resilient loading, retry states, and accessible empty/error states.
- [ ] Bangla and English localization, with consistent date/time, number, and text handling.
- [ ] Analytics for activation, verification completion, retention, feature adoption, and safety outcomes using privacy-minimizing event data.
- [ ] Admin analytics for university onboarding, moderation volume, and platform health without exposing unnecessary student data.

## P0/P1 acceptance gates

- [ ] No critical/high security findings; all RLS and Storage policies have automated negative tests.
- [ ] No unverified university domains used for email-based student verification.
- [ ] Authentication, verification, account deletion, and consent flows pass real-user tests.
- [ ] All primary flows work on current Android mobile browsers and desktop browsers.
- [ ] Build, typecheck, lint (if configured), unit, integration, and end-to-end tests pass.
- [ ] Production smoke tests confirm sign-in, profile, feed, academic spaces, and core data access.
- [ ] Monitoring, backup, restore, rollback, and support contact procedures are documented.

## Suggested implementation sequence

1. Close P0 security, auth, verification, account lifecycle, and production deployment gates.
2. Complete student profiles, verified university directory, campus membership, and moderation foundations.
3. Deliver academic collaboration (course spaces, Q&A, study groups, resources).
4. Deliver events, clubs, notifications, and student directory.
5. Deliver Campus Connect only after verification, adult eligibility, consent, blocking/reporting, and messaging restrictions pass review.
6. Deliver marketplace and opportunities.
7. Improve messaging, performance, localization, analytics, and growth.

## Engineering rules

- Keep production changes isolated in feature branches and draft PRs until the full candidate set is reviewed together.
- Do not merge a feature based solely on UI completion; require schema/RLS, integration, accessibility, and real-data validation.
- Do not commit secrets or service-role credentials. Use GitHub Actions secrets and least-privilege service accounts.
- Keep Supabase on the currently selected production project; no backend migration or paid plan change without explicit approval.
- Update this checklist as features are implemented and link each item to its PR, tests, and release evidence.
