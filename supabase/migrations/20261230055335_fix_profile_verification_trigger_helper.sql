-- The campus staff helper was moved to the private schema, but the
-- profile-protection trigger still referenced the removed public function.
-- Restore the intended staff check without exposing the helper publicly.
CREATE OR REPLACE FUNCTION public.protect_profile_verification_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() = OLD.id
     AND NOT private.is_campus_staff(
       auth.uid(),
       OLD.university_id,
       ARRAY['admin']::public.campus_staff_role[]
     ) THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Verification status is managed by campus staff';
    END IF;

    IF OLD.university_id IS NOT NULL
       AND NEW.university_id IS DISTINCT FROM OLD.university_id THEN
      RAISE EXCEPTION 'A verified campus selection cannot be changed';
    END IF;

    IF OLD.university_id IS NULL
       AND NEW.university_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM public.universities u
         WHERE u.id = NEW.university_id AND u.active
       ) THEN
      RAISE EXCEPTION 'Choose an active university';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
