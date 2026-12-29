-- Public-first discovery: students explicitly opt individual posts into the public feed.
-- Existing posts remain private because the new flag defaults to false.
ALTER TABLE public.campus_posts
  ADD COLUMN IF NOT EXISTS public_visible boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.campus_posts.public_visible IS
  'When true, the post may appear in the anonymous public activity preview. Private by default.';

-- A narrowly scoped view is the only anonymous read surface. It deliberately excludes
-- author IDs, profile data, exact location, pricing, media paths, and interaction records.
DROP VIEW IF EXISTS public.public_campus_activity;
CREATE VIEW public.public_campus_activity
WITH (security_barrier = true)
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
