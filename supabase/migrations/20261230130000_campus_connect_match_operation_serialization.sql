-- Serialize message and meeting operations against unmatch/block updates.
-- Locking the active match row ensures a concurrent block/unmatch either waits for
-- this operation (and then removes its private records) or completes first and
-- causes this operation to reject the now-inactive match.

CREATE OR REPLACE FUNCTION public.campus_connect_send_message(
  target_match_id uuid,
  message_body text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, pg_catalog
AS $$
DECLARE
  actor uuid := auth.uid();
  locked_match_id uuid;
  new_message_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF char_length(btrim(message_body)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Message must be between 1 and 2000 characters';
  END IF;

  SELECT m.id INTO locked_match_id
  FROM public.campus_connect_matches m
  WHERE m.id = target_match_id
    AND m.status = 'active'
    AND actor IN (m.user_one_id, m.user_two_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
         OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
    )
  FOR UPDATE OF m;

  IF locked_match_id IS NULL THEN
    RAISE EXCEPTION 'Messaging is available only in an active, unblocked mutual match';
  END IF;

  IF (SELECT count(*) FROM public.campus_connect_messages
      WHERE sender_id = actor AND created_at > now() - interval '5 minutes') >= 20
  THEN RAISE EXCEPTION 'Message rate limit reached'; END IF;

  INSERT INTO public.campus_connect_messages(match_id, sender_id, body)
  VALUES (target_match_id, actor, btrim(message_body))
  RETURNING id INTO new_message_id;
  RETURN new_message_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_propose_meeting(
  target_match_id uuid,
  venue text,
  venue_kind text,
  meeting_time timestamptz,
  message text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, pg_catalog
AS $$
DECLARE
  actor uuid := auth.uid();
  locked_match_id uuid;
  new_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF meeting_time IS NULL OR meeting_time <= now()
     OR meeting_time > now() + interval '90 days' THEN
    RAISE EXCEPTION 'Choose a future time within 90 days';
  END IF;
  IF venue IS NULL OR char_length(btrim(venue)) NOT BETWEEN 2 AND 160
     OR char_length(coalesce(message,'')) > 500 THEN
    RAISE EXCEPTION 'Invalid meeting details';
  END IF;
  IF venue_kind IS NULL
     OR venue_kind NOT IN ('campus_public','cafe','public_place','online') THEN
    RAISE EXCEPTION 'Choose a public or online meeting venue';
  END IF;

  SELECT m.id INTO locked_match_id
  FROM public.campus_connect_matches m
  WHERE m.id = target_match_id
    AND m.status = 'active'
    AND actor IN (m.user_one_id, m.user_two_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
         OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
    )
  FOR UPDATE OF m;

  IF locked_match_id IS NULL THEN
    RAISE EXCEPTION 'Meeting plans require an active, unblocked mutual match';
  END IF;

  INSERT INTO public.campus_connect_meeting_plans(
    match_id, proposed_by, venue_name, venue_type, proposed_at, note
  )
  VALUES (
    target_match_id, actor, btrim(venue), venue_kind, meeting_time,
    btrim(coalesce(message,''))
  )
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_respond_meeting(
  target_plan_id uuid,
  decision text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, pg_catalog
AS $$
DECLARE
  actor uuid := auth.uid();
  plan public.campus_connect_meeting_plans%ROWTYPE;
BEGIN
  IF actor IS NULL OR decision IS NULL
     OR decision NOT IN ('accepted','declined','cancelled') THEN
    RAISE EXCEPTION 'Invalid response';
  END IF;

  -- Lock both rows: block/unmatch must serialize on the match, and only one
  -- participant response may transition a pending plan.
  SELECT p.* INTO plan
  FROM public.campus_connect_meeting_plans p
  JOIN public.campus_connect_matches m ON m.id = p.match_id
  WHERE p.id = target_plan_id
    AND m.status = 'active'
    AND actor IN (m.user_one_id, m.user_two_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
         OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
    )
  FOR UPDATE OF m, p;

  IF plan.id IS NULL THEN RAISE EXCEPTION 'Meeting plan unavailable'; END IF;
  IF decision = 'cancelled' AND plan.proposed_by <> actor THEN
    RAISE EXCEPTION 'Only the proposer can cancel this plan';
  END IF;
  IF decision IN ('accepted','declined') AND plan.proposed_by = actor THEN
    RAISE EXCEPTION 'The other matched student must respond';
  END IF;
  IF plan.status <> 'pending' THEN
    RAISE EXCEPTION 'Meeting plan is no longer pending';
  END IF;

  UPDATE public.campus_connect_meeting_plans
  SET status = decision, responded_by = actor, responded_at = now(), updated_at = now()
  WHERE id = target_plan_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.campus_connect_send_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_send_message(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_propose_meeting(uuid, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_propose_meeting(uuid, text, text, timestamptz, text) TO authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_respond_meeting(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_respond_meeting(uuid, text) TO authenticated;

-- Unmatch uses the same pair-level advisory lock as like, pass and block.
-- Acquire it before updating the match row to avoid lock-order inversions.
CREATE OR REPLACE FUNCTION public.campus_connect_unmatch(target_match_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, pg_catalog
AS $$
DECLARE
  actor uuid := auth.uid();
  low_id uuid;
  high_id uuid;
  did_unmatch boolean := false;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT m.user_one_id, m.user_two_id INTO low_id, high_id
  FROM public.campus_connect_matches m
  WHERE m.id = target_match_id AND m.status = 'active'
    AND actor IN (m.user_one_id, m.user_two_id);
  IF low_id IS NULL OR high_id IS NULL THEN RETURN false; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    LEAST(low_id, high_id)::text || ':' || GREATEST(low_id, high_id)::text, 0));

  UPDATE public.campus_connect_matches
  SET status = 'unmatched', ended_at = now()
  WHERE id = target_match_id AND status = 'active'
    AND actor IN (user_one_id, user_two_id);
  did_unmatch := FOUND;
  IF did_unmatch THEN
    DELETE FROM public.campus_connect_messages WHERE match_id = target_match_id;
    DELETE FROM public.campus_connect_meeting_plans WHERE match_id = target_match_id;
    DELETE FROM public.campus_connect_likes
    WHERE (from_user_id = actor AND to_user_id IN (low_id, high_id))
       OR (to_user_id = actor AND from_user_id IN (low_id, high_id));
  END IF;
  RETURN did_unmatch;
END;
$$;
REVOKE ALL ON FUNCTION public.campus_connect_unmatch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_unmatch(uuid) TO authenticated;
