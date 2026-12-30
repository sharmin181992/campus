-- Campus Connect launch gate: keep existing matches available while blocking
-- new opt-ins, discovery, likes and passes until independent age verification exists.
CREATE TABLE IF NOT EXISTS private.campus_connect_launch_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton IS TRUE),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL DEFAULT 'Independent adult-eligibility verification is not yet implemented.'
);
ALTER TABLE private.campus_connect_launch_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.campus_connect_launch_control FROM PUBLIC, anon, authenticated;
INSERT INTO private.campus_connect_launch_control (singleton, enabled)
VALUES (true, false)
ON CONFLICT (singleton) DO NOTHING;

CREATE OR REPLACE FUNCTION private.campus_connect_is_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT c.enabled
     FROM private.campus_connect_launch_control AS c
     WHERE c.singleton IS TRUE),
    false
  );
$$;
REVOKE ALL ON FUNCTION private.campus_connect_is_enabled() FROM PUBLIC, anon, authenticated;

-- Move the original implementations out of the exposed API schema. The public
-- wrappers below enforce the global switch before invoking the unchanged logic.
ALTER FUNCTION public.campus_connect_discover(integer) SET SCHEMA private;
ALTER FUNCTION private.campus_connect_discover(integer) RENAME TO campus_connect_discover_unrestricted;
ALTER FUNCTION public.campus_connect_like(uuid) SET SCHEMA private;
ALTER FUNCTION private.campus_connect_like(uuid) RENAME TO campus_connect_like_unrestricted;
ALTER FUNCTION public.campus_connect_pass(uuid) SET SCHEMA private;
ALTER FUNCTION private.campus_connect_pass(uuid) RENAME TO campus_connect_pass_unrestricted;
ALTER FUNCTION public.campus_connect_set_preferences(boolean,boolean,boolean,text,text) SET SCHEMA private;
ALTER FUNCTION private.campus_connect_set_preferences(boolean,boolean,boolean,text,text) RENAME TO campus_connect_set_preferences_unrestricted;

REVOKE ALL ON FUNCTION private.campus_connect_discover_unrestricted(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.campus_connect_like_unrestricted(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.campus_connect_pass_unrestricted(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.campus_connect_set_preferences_unrestricted(boolean,boolean,boolean,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_get_launch_status()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'auth', 'pg_catalog'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  RETURN private.campus_connect_is_enabled();
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_get_launch_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_get_launch_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_discover(result_limit integer DEFAULT 20)
RETURNS TABLE (student_id uuid, display_name text, department text, study_year smallint, bio text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'pg_catalog'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT private.campus_connect_is_enabled() THEN
    RAISE EXCEPTION 'Campus Connect discovery is temporarily paused pending independent adult-eligibility verification';
  END IF;
  RETURN QUERY SELECT * FROM private.campus_connect_discover_unrestricted(result_limit);
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_discover(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_discover(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_like(target_user_id uuid)
RETURNS TABLE (is_match boolean, created_match_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'pg_catalog'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT private.campus_connect_is_enabled() THEN
    RAISE EXCEPTION 'Campus Connect likes are temporarily paused pending independent adult-eligibility verification';
  END IF;
  RETURN QUERY SELECT * FROM private.campus_connect_like_unrestricted(target_user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_like(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_like(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_pass(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'pg_catalog'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT private.campus_connect_is_enabled() THEN
    RAISE EXCEPTION 'Campus Connect discovery actions are temporarily paused';
  END IF;
  PERFORM private.campus_connect_pass_unrestricted(target_user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_pass(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_pass(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_set_preferences(
  enabled boolean,
  paused boolean,
  adult_confirmed boolean,
  consent_version text,
  intent text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'pg_catalog'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF enabled AND NOT private.campus_connect_is_enabled() THEN
    RAISE EXCEPTION 'New Campus Connect opt-ins and preference changes are temporarily disabled pending independent adult-eligibility verification';
  END IF;
  PERFORM private.campus_connect_set_preferences_unrestricted(
    enabled, paused, adult_confirmed, consent_version, intent
  );
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_set_preferences(boolean,boolean,boolean,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_set_preferences(boolean,boolean,boolean,text,text) TO authenticated;

COMMENT ON TABLE private.campus_connect_launch_control IS
  'Server-side Campus Connect launch switch. Keep disabled until independent adult-eligibility verification is implemented and approved.';
