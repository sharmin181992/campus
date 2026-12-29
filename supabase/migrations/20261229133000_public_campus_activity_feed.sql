-- Public-first discovery: students explicitly opt individual posts into the public feed.
-- Existing posts remain private because the new flag defaults to false.
ALTER TABLE public.campus_posts
  ADD COLUMN IF NOT EXISTS public_visible boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.campus_posts.public_visible IS
  'When true, the post may appear in the anonymous public activity preview. Private by default.';

-- Anonymous visitors receive column-level access only to fields needed for this view.
-- Do not grant anon unrestricted SELECT on campus_posts or profiles.
REVOKE ALL PRIVILEGES ON public.campus_posts FROM anon;
GRANT SELECT (id, university_id, kind, title, body, subject, status, public_visible, created_at)
  ON public.campus_posts TO anon;

REVOKE ALL PRIVILEGES ON public.universities FROM anon;
GRANT SELECT (id, name, short_name, active)
  ON public.universities TO anon;

DROP POLICY IF EXISTS "anonymous visitors read explicitly public posts" ON public.campus_posts;
CREATE POLICY "anonymous visitors read explicitly public posts"
  ON public.campus_posts
  FOR SELECT
  TO anon
  USING (public_visible IS TRUE AND status = 'open');

-- security_invoker makes the view obey the caller's underlying table privileges and RLS.
-- security_barrier prevents unsafe predicate reordering across the public/private boundary.
-- The projection intentionally excludes author IDs, profile data, exact location, pricing,
-- media paths, private replies, and interaction records.
DROP VIEW IF EXISTS public.public_campus_activity;
CREATE VIEW public.public_campus_activity
WITH (security_invoker = true, security_barrier = true)
AS
SELECT
  p.id,
  p.kind,
  p.title,
  p.body,
  p.subject,
  p.created_at,
  u.name AS university_name,
  u.short_name AS university_short_name
FROM public.campus_posts AS p
JOIN public.universities AS u ON u.id = p.university_id
WHERE p.public_visible IS TRUE
  AND p.status = 'open'
  AND u.active IS TRUE;

REVOKE ALL ON public.public_campus_activity FROM PUBLIC;
GRANT SELECT ON public.public_campus_activity TO anon, authenticated;
