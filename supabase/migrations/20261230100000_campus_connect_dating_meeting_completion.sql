-- Campus Connect dating and safe-meeting completion.
-- Additive migration: existing matching data is preserved; no production apply is performed here.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS campus_connect_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS campus_connect_consent_version text,
  ADD COLUMN IF NOT EXISTS campus_connect_intent text NOT NULL DEFAULT 'open_to_connections'
    CHECK (campus_connect_intent IN ('dating','friendship','meeting_people','open_to_connections'));

COMMENT ON COLUMN public.profiles.campus_connect_paused IS
  'Temporary discovery pause; existing matches remain available.';
COMMENT ON COLUMN public.profiles.campus_connect_consent_version IS
  'Version of Campus Connect consent accepted by the student.';
COMMENT ON COLUMN public.profiles.campus_connect_intent IS
  'Student-selected connection intention shown only to eligible Campus Connect students.';

CREATE TABLE IF NOT EXISTS public.campus_connect_passes (
  from_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_user_id, to_user_id),
  CONSTRAINT campus_connect_passes_no_self CHECK (from_user_id <> to_user_id)
);
CREATE INDEX IF NOT EXISTS campus_connect_passes_recent_idx
  ON public.campus_connect_passes (from_user_id, created_at DESC);
ALTER TABLE public.campus_connect_passes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.campus_connect_passes FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.campus_connect_meeting_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.campus_connect_matches(id) ON DELETE CASCADE,
  proposed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  venue_name text NOT NULL CHECK (char_length(btrim(venue_name)) BETWEEN 2 AND 160),
  venue_type text NOT NULL CHECK (venue_type IN ('campus_public','cafe','public_place','online')),
  proposed_at timestamptz NOT NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  responded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campus_connect_meeting_plans_match_idx
  ON public.campus_connect_meeting_plans (match_id, created_at DESC);
ALTER TABLE public.campus_connect_meeting_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "matched students read meeting plans" ON public.campus_connect_meeting_plans;
CREATE POLICY "active unblocked matched students read meeting plans"
  ON public.campus_connect_meeting_plans FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.campus_connect_matches m
    WHERE m.id = match_id AND m.status = 'active'
      AND auth.uid() IN (m.user_one_id,m.user_two_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.student_blocks b
        WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
           OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
      )
  ));
REVOKE ALL ON public.campus_connect_meeting_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.campus_connect_meeting_plans TO authenticated;

CREATE OR REPLACE FUNCTION public.campus_connect_set_preferences(
  enabled boolean,
  paused boolean,
  adult_confirmed boolean,
  consent_version text,
  intent text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
p public.profiles%ROWTYPE;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF intent IS NULL OR intent NOT IN ('dating','friendship','meeting_people','open_to_connections') THEN
    RAISE EXCEPTION 'Invalid connection intention';
  END IF;
  SELECT * INTO p FROM public.profiles WHERE id = actor FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Student profile not found'; END IF;
  IF enabled AND (p.verification_status <> 'verified' OR p.university_id IS NULL OR adult_confirmed IS NOT TRUE) THEN
    RAISE EXCEPTION 'Verified university membership and adult eligibility confirmation are required';
  END IF;
  IF enabled AND (consent_version IS NULL OR char_length(consent_version) NOT BETWEEN 1 AND 40) THEN
    RAISE EXCEPTION 'A valid consent version is required';
  END IF;
  UPDATE public.profiles
  SET campus_connect_enabled = enabled,
      campus_connect_paused = CASE WHEN enabled THEN paused ELSE false END,
      campus_connect_adult_confirmed_at = CASE
        WHEN NOT enabled THEN NULL
        WHEN adult_confirmed AND campus_connect_adult_confirmed_at IS NULL THEN now()
        ELSE campus_connect_adult_confirmed_at END,
      campus_connect_consent_version = CASE WHEN enabled THEN consent_version ELSE NULL END,
      campus_connect_intent = intent,
      updated_at = now()
  WHERE id = actor;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_pass(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
a public.profiles%ROWTYPE;
b public.profiles%ROWTYPE;
BEGIN
  IF actor IS NULL OR target_user_id IS NULL OR actor = target_user_id THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;
  -- Use the same pair lock as campus_connect_like so pass and like cannot race.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    LEAST(actor,target_user_id)::text || ':' || GREATEST(actor,target_user_id)::text, 0));
  SELECT * INTO a FROM public.profiles WHERE id = actor;
  SELECT * INTO b FROM public.profiles WHERE id = target_user_id;
  IF a.id IS NULL OR b.id IS NULL
     OR a.verification_status <> 'verified' OR b.verification_status <> 'verified'
     OR a.university_id IS NULL OR a.university_id <> b.university_id
     OR NOT a.campus_connect_enabled OR a.campus_connect_paused
     OR NOT b.campus_connect_enabled OR b.campus_connect_paused
     OR a.campus_connect_adult_confirmed_at IS NULL OR b.campus_connect_adult_confirmed_at IS NULL
     OR NOT a.is_discoverable OR NOT b.is_discoverable THEN
    RAISE EXCEPTION 'This student is not eligible for discovery';
  END IF;
  IF EXISTS (SELECT 1 FROM public.student_blocks
    WHERE (blocker_id=actor AND blocked_id=target_user_id)
       OR (blocker_id=target_user_id AND blocked_id=actor)) THEN
    RAISE EXCEPTION 'This connection is unavailable';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.campus_connect_passes
    WHERE from_user_id=actor AND to_user_id=target_user_id) THEN
    IF (SELECT count(*) FROM public.campus_connect_passes
        WHERE from_user_id=actor AND created_at>now()-interval '24 hours')>=100 THEN
      RAISE EXCEPTION 'Daily pass limit reached';
    END IF;
    INSERT INTO public.campus_connect_passes(from_user_id,to_user_id)
    VALUES(actor,target_user_id) ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_block(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR target_user_id IS NULL OR actor = target_user_id THEN
    RAISE EXCEPTION 'Invalid block request';
  END IF;
  -- Serialize block with like/pass decisions for this student pair.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    LEAST(actor,target_user_id)::text || ':' || GREATEST(actor,target_user_id)::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=target_user_id) THEN
    RAISE EXCEPTION 'Student not found';
  END IF;
  INSERT INTO public.student_blocks(blocker_id,blocked_id)
  VALUES(actor,target_user_id) ON CONFLICT DO NOTHING;
  UPDATE public.campus_connect_matches
  SET status='unmatched',ended_at=now()
  WHERE status='active'
    AND ((user_one_id=actor AND user_two_id=target_user_id)
      OR (user_one_id=target_user_id AND user_two_id=actor));
  DELETE FROM public.campus_connect_messages
  WHERE match_id IN (
    SELECT id FROM public.campus_connect_matches
    WHERE (user_one_id=actor AND user_two_id=target_user_id)
       OR (user_one_id=target_user_id AND user_two_id=actor)
  );
  DELETE FROM public.campus_connect_meeting_plans
  WHERE match_id IN (
    SELECT id FROM public.campus_connect_matches
    WHERE (user_one_id=actor AND user_two_id=target_user_id)
       OR (user_one_id=target_user_id AND user_two_id=actor)
  );
  DELETE FROM public.campus_connect_likes
  WHERE (from_user_id=actor AND to_user_id=target_user_id)
     OR (from_user_id=target_user_id AND to_user_id=actor);
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_propose_meeting(
  target_match_id uuid,
  venue text,
  venue_kind text,
  meeting_time timestamptz,
  message text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
new_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF meeting_time IS NULL OR meeting_time <= now() OR meeting_time > now() + interval '90 days' THEN
    RAISE EXCEPTION 'Choose a future time within 90 days';
  END IF;
  IF venue IS NULL OR char_length(btrim(venue)) NOT BETWEEN 2 AND 160 OR char_length(coalesce(message,'')) > 500 THEN
    RAISE EXCEPTION 'Invalid meeting details';
  END IF;
  IF venue_kind IS NULL OR venue_kind NOT IN ('campus_public','cafe','public_place','online') THEN
    RAISE EXCEPTION 'Choose a public or online meeting venue';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.campus_connect_matches m
    WHERE m.id=target_match_id AND m.status='active'
      AND actor IN (m.user_one_id,m.user_two_id)
      AND NOT EXISTS (SELECT 1 FROM public.student_blocks b
        WHERE (b.blocker_id=m.user_one_id AND b.blocked_id=m.user_two_id)
           OR (b.blocker_id=m.user_two_id AND b.blocked_id=m.user_one_id))) THEN
    RAISE EXCEPTION 'Meeting plans require an active, unblocked mutual match';
  END IF;
  INSERT INTO public.campus_connect_meeting_plans(match_id,proposed_by,venue_name,venue_type,proposed_at,note)
  VALUES(target_match_id,actor,btrim(venue),venue_kind,meeting_time,btrim(coalesce(message,'')))
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_respond_meeting(
  target_plan_id uuid,
  decision text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
plan public.campus_connect_meeting_plans%ROWTYPE;
BEGIN
  IF actor IS NULL OR decision IS NULL OR decision NOT IN ('accepted','declined','cancelled') THEN
    RAISE EXCEPTION 'Invalid response';
  END IF;
  SELECT p.* INTO plan
  FROM public.campus_connect_meeting_plans p
  JOIN public.campus_connect_matches m ON m.id=p.match_id
  WHERE p.id=target_plan_id AND m.status='active'
    AND actor IN (m.user_one_id,m.user_two_id)
    AND NOT EXISTS (SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id=m.user_one_id AND b.blocked_id=m.user_two_id)
         OR (b.blocker_id=m.user_two_id AND b.blocked_id=m.user_one_id))
  FOR UPDATE OF p;
  IF plan.id IS NULL THEN RAISE EXCEPTION 'Meeting plan unavailable'; END IF;
  IF decision='cancelled' AND plan.proposed_by<>actor THEN
    RAISE EXCEPTION 'Only the proposer can cancel this plan';
  END IF;
  IF decision IN ('accepted','declined') AND plan.proposed_by=actor THEN
    RAISE EXCEPTION 'The other matched student must respond';
  END IF;
  IF plan.status<>'pending' THEN RAISE EXCEPTION 'Meeting plan is no longer pending'; END IF;
  UPDATE public.campus_connect_meeting_plans
  SET status=decision,responded_by=actor,responded_at=now(),updated_at=now()
  WHERE id=target_plan_id;
  RETURN true;
END;
$$;

-- Ensure paused users are never returned in discovery or eligible to like.
CREATE OR REPLACE FUNCTION public.campus_connect_discover(result_limit integer DEFAULT 20)
RETURNS TABLE (student_id uuid, display_name text, department text, study_year smallint, bio text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
actor_profile public.profiles%ROWTYPE;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO actor_profile FROM public.profiles WHERE id=actor;
  IF actor_profile.id IS NULL OR actor_profile.verification_status<>'verified'
     OR NOT actor_profile.campus_connect_enabled OR actor_profile.campus_connect_paused
     OR actor_profile.campus_connect_adult_confirmed_at IS NULL OR actor_profile.university_id IS NULL THEN
    RAISE EXCEPTION 'Enable Campus Connect and complete student verification first';
  END IF;
  RETURN QUERY
  SELECT p.id,p.display_name,p.department,p.study_year,p.bio
  FROM public.profiles p
  WHERE p.id<>actor AND p.university_id=actor_profile.university_id
    AND p.verification_status='verified' AND p.is_discoverable IS TRUE
    AND p.campus_connect_enabled IS TRUE AND p.campus_connect_paused IS FALSE
    AND p.campus_connect_adult_confirmed_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id=actor AND b.blocked_id=p.id)
         OR (b.blocker_id=p.id AND b.blocked_id=actor))
    AND NOT EXISTS (SELECT 1 FROM public.campus_connect_likes l
      WHERE l.from_user_id=actor AND l.to_user_id=p.id)
    AND NOT EXISTS (SELECT 1 FROM public.campus_connect_passes s
      WHERE s.from_user_id=actor AND s.to_user_id=p.id)
  ORDER BY p.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(result_limit,20),1),40);
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_like(target_user_id uuid)
RETURNS TABLE (is_match boolean, created_match_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid();
a public.profiles%ROWTYPE;
b public.profiles%ROWTYPE;
low_id uuid;
high_id uuid;
result_id uuid;
BEGIN
  IF actor IS NULL OR target_user_id IS NULL OR target_user_id=actor THEN RAISE EXCEPTION 'Invalid student'; END IF;
  -- Serialize pair-level like/pass decisions to prevent a concurrent mutual-like race.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    LEAST(actor,target_user_id)::text || ':' || GREATEST(actor,target_user_id)::text, 0));
  SELECT * INTO a FROM public.profiles WHERE id=actor;
  SELECT * INTO b FROM public.profiles WHERE id=target_user_id;
  IF a.id IS NULL OR b.id IS NULL
    OR a.verification_status<>'verified' OR b.verification_status<>'verified'
    OR a.university_id IS NULL OR a.university_id<>b.university_id
    OR NOT a.campus_connect_enabled OR a.campus_connect_paused
    OR NOT b.campus_connect_enabled OR b.campus_connect_paused
    OR a.campus_connect_adult_confirmed_at IS NULL OR b.campus_connect_adult_confirmed_at IS NULL
    OR NOT a.is_discoverable OR NOT b.is_discoverable THEN
    RAISE EXCEPTION 'Campus Connect eligibility requirements are not met';
  END IF;
  IF EXISTS (SELECT 1 FROM public.student_blocks
    WHERE (blocker_id=actor AND blocked_id=target_user_id)
       OR (blocker_id=target_user_id AND blocked_id=actor)) THEN RAISE EXCEPTION 'This connection is unavailable'; END IF;
  IF EXISTS (SELECT 1 FROM public.campus_connect_passes
    WHERE from_user_id=actor AND to_user_id=target_user_id) THEN
    RAISE EXCEPTION 'You have already passed on this student';
  END IF;
  IF EXISTS (SELECT 1 FROM public.campus_connect_passes
    WHERE from_user_id=target_user_id AND to_user_id=actor) THEN
    RAISE EXCEPTION 'This connection is unavailable';
  END IF;
  IF (SELECT count(*) FROM public.campus_connect_likes
      WHERE from_user_id=actor AND created_at>now()-interval '24 hours')>=40 THEN
    RAISE EXCEPTION 'Daily like limit reached';
  END IF;
  INSERT INTO public.campus_connect_likes(from_user_id,to_user_id)
  VALUES(actor,target_user_id) ON CONFLICT DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.campus_connect_likes
    WHERE from_user_id=target_user_id AND to_user_id=actor) THEN
    low_id:=LEAST(actor,target_user_id); high_id:=GREATEST(actor,target_user_id);
    -- Never revive private history from an older unmatched match.
    DELETE FROM public.campus_connect_messages
    WHERE match_id IN (
      SELECT id FROM public.campus_connect_matches
      WHERE user_one_id=low_id AND user_two_id=high_id AND status='unmatched'
    );
    DELETE FROM public.campus_connect_meeting_plans
    WHERE match_id IN (
      SELECT id FROM public.campus_connect_matches
      WHERE user_one_id=low_id AND user_two_id=high_id AND status='unmatched'
    );
    INSERT INTO public.campus_connect_matches(user_one_id,user_two_id,university_id)
    VALUES(low_id,high_id,a.university_id)
    ON CONFLICT(user_one_id,user_two_id) DO UPDATE
      SET status='active',matched_at=now(),ended_at=NULL
    RETURNING id INTO result_id;
    RETURN QUERY SELECT true,result_id;
  ELSE
    RETURN QUERY SELECT false,NULL::uuid;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.campus_connect_set_preferences(boolean,boolean,boolean,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_pass(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_block(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_propose_meeting(uuid,text,text,timestamptz,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_respond_meeting(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_discover(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.campus_connect_like(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_set_preferences(boolean,boolean,boolean,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_pass(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_block(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_propose_meeting(uuid,text,text,timestamptz,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_respond_meeting(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_discover(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.campus_connect_like(uuid) FROM PUBLIC, anon;

-- An unmatched conversation is permanently closed. Clear its private history so a
-- later fresh mutual match cannot expose messages or meeting plans from the old match.
CREATE OR REPLACE FUNCTION public.campus_connect_unmatch(target_match_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE actor uuid := auth.uid(); did_unmatch boolean := false;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  UPDATE public.campus_connect_matches
  SET status='unmatched', ended_at=now()
  WHERE id=target_match_id AND status='active'
    AND actor IN (user_one_id,user_two_id);
  did_unmatch := FOUND;
  IF did_unmatch THEN
    DELETE FROM public.campus_connect_messages WHERE match_id=target_match_id;
    DELETE FROM public.campus_connect_meeting_plans WHERE match_id=target_match_id;
    DELETE FROM public.campus_connect_likes
    WHERE (from_user_id=actor AND to_user_id IN (
      SELECT CASE WHEN user_one_id=actor THEN user_two_id ELSE user_one_id END
      FROM public.campus_connect_matches WHERE id=target_match_id
    )) OR (to_user_id=actor AND from_user_id IN (
      SELECT CASE WHEN user_one_id=actor THEN user_two_id ELSE user_one_id END
      FROM public.campus_connect_matches WHERE id=target_match_id
    ));
  END IF;
  RETURN did_unmatch;
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_unmatch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_unmatch(uuid) TO authenticated;


-- Enable realtime delivery for newly inserted match messages when the standard
-- Supabase Realtime publication is present. Existing publication membership is preserved.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.campus_connect_messages;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END;
$$;
