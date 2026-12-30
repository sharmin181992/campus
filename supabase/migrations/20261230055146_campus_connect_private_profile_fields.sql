-- Keep Campus Connect consent and discovery preferences private.
-- The profiles RLS policy permits same-campus profile reads, so these fields
-- must not be exposed through ordinary profiles SELECT queries.
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (
  id, university_id, display_name, department, study_year, bio,
  avatar_path, is_discoverable, verification_status, verified_at,
  created_at, updated_at
) ON public.profiles TO authenticated;

-- Users may edit ordinary profile fields, but verification and Campus Connect
-- consent state are writable only through trusted security-definer functions.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (
  display_name, university_id, department, study_year, bio,
  avatar_path, is_discoverable
) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_get_preferences()
RETURNS TABLE (
  campus_connect_enabled boolean,
  campus_connect_paused boolean,
  campus_connect_adult_confirmed_at timestamptz,
  campus_connect_consent_version text,
  campus_connect_intent text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = auth, pg_catalog
AS $$
  SELECT
    p.campus_connect_enabled,
    p.campus_connect_paused,
    p.campus_connect_adult_confirmed_at,
    p.campus_connect_consent_version,
    p.campus_connect_intent
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.campus_connect_get_preferences() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_get_preferences() TO authenticated;
