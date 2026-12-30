-- Anonymous access is limited to the explicit public-campus projection.
-- All other public-schema tables remain authenticated-only, even when a future
-- RLS policy is accidentally too broad.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon;

GRANT SELECT (id, university_id, kind, title, body, subject, status, public_visible, created_at)
  ON public.campus_posts TO anon;
GRANT SELECT (id, name, short_name, active)
  ON public.universities TO anon;
GRANT SELECT ON public.public_campus_activity TO anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;
