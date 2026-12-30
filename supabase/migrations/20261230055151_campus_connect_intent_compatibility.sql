-- Enforce mutual compatibility of Campus Connect connection intentions.
-- "Open to connections" is compatible with every intention; all other intentions
-- are compatible only with the same intention. Enforce in discovery and RPCs.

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
     OR NOT a.is_discoverable OR NOT b.is_discoverable
     OR NOT (
       a.campus_connect_intent = b.campus_connect_intent
       OR a.campus_connect_intent = 'open_to_connections'
       OR b.campus_connect_intent = 'open_to_connections'
     ) THEN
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
    AND (
      actor_profile.campus_connect_intent = 'open_to_connections'
      OR p.campus_connect_intent = 'open_to_connections'
      OR p.campus_connect_intent = actor_profile.campus_connect_intent
    )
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
    OR NOT a.is_discoverable OR NOT b.is_discoverable
    OR NOT (
      a.campus_connect_intent = b.campus_connect_intent
      OR a.campus_connect_intent = 'open_to_connections'
      OR b.campus_connect_intent = 'open_to_connections'
    ) THEN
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
