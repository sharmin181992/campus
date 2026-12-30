-- Campus Connect: opt-in, verified, same-university mutual matching.
-- No profile is discoverable in Campus Connect until the student explicitly enables it
-- and confirms they are an adult. Likes are private; a match is created only on reciprocity.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS campus_connect_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS campus_connect_adult_confirmed_at timestamptz;

COMMENT ON COLUMN public.profiles.campus_connect_enabled IS
  'Explicit opt-in to Campus Connect discovery. Defaults off.';
COMMENT ON COLUMN public.profiles.campus_connect_adult_confirmed_at IS
  'Timestamp of the student self-confirming adult eligibility for Campus Connect.';

CREATE TABLE IF NOT EXISTS public.campus_connect_likes (
  from_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_user_id, to_user_id),
  CONSTRAINT campus_connect_likes_no_self CHECK (from_user_id <> to_user_id)
);
CREATE INDEX IF NOT EXISTS campus_connect_likes_to_user_idx
  ON public.campus_connect_likes (to_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.campus_connect_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_one_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_two_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unmatched')),
  matched_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT campus_connect_matches_ordered CHECK (user_one_id < user_two_id),
  CONSTRAINT campus_connect_matches_unique_pair UNIQUE (user_one_id, user_two_id)
);
CREATE INDEX IF NOT EXISTS campus_connect_matches_user_one_idx
  ON public.campus_connect_matches (user_one_id, status, matched_at DESC);
CREATE INDEX IF NOT EXISTS campus_connect_matches_user_two_idx
  ON public.campus_connect_matches (user_two_id, status, matched_at DESC);

CREATE TABLE IF NOT EXISTS public.campus_connect_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.campus_connect_matches(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campus_connect_messages_match_created_idx
  ON public.campus_connect_messages (match_id, created_at);

ALTER TABLE public.campus_connect_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_connect_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_connect_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "students read their own outgoing likes" ON public.campus_connect_likes;
CREATE POLICY "students read their own outgoing likes"
  ON public.campus_connect_likes FOR SELECT TO authenticated
  USING (from_user_id = (select auth.uid()));

DROP POLICY IF EXISTS "matched students read their matches" ON public.campus_connect_matches;
CREATE POLICY "matched students read their matches"
  ON public.campus_connect_matches FOR SELECT TO authenticated
  USING ((select auth.uid()) IN (user_one_id, user_two_id));

DROP POLICY IF EXISTS "active matched students read messages" ON public.campus_connect_messages;
CREATE POLICY "active matched students read messages"
  ON public.campus_connect_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campus_connect_matches m
      WHERE m.id = match_id AND m.status = 'active'
        AND (select auth.uid()) IN (m.user_one_id, m.user_two_id)
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.campus_connect_matches m
      JOIN public.student_blocks b
        ON (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
        OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
      WHERE m.id = match_id
    )
  );

DROP POLICY IF EXISTS "active matched students send messages" ON public.campus_connect_messages;
CREATE POLICY "active matched students send messages"
  ON public.campus_connect_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.campus_connect_matches m
      WHERE m.id = match_id AND m.status = 'active'
        AND (select auth.uid()) IN (m.user_one_id, m.user_two_id)
        AND NOT EXISTS (
          SELECT 1 FROM public.student_blocks b
          WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
             OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
        )
    )
  );

REVOKE ALL ON public.campus_connect_likes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.campus_connect_likes TO authenticated;
REVOKE ALL ON public.campus_connect_matches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.campus_connect_matches TO authenticated;
REVOKE ALL ON public.campus_connect_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.campus_connect_messages TO authenticated;

-- RPC: record a private like, enforce opt-in/adult/verification/same-campus eligibility,
-- block checks and a conservative daily limit; create a match only for mutual likes.
CREATE OR REPLACE FUNCTION public.campus_connect_like(target_user_id uuid)
RETURNS TABLE (is_match boolean, created_match_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  actor_profile public.profiles%ROWTYPE;
  target_profile public.profiles%ROWTYPE;
  low_id uuid;
  high_id uuid;
  result_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF target_user_id IS NULL OR target_user_id = actor THEN RAISE EXCEPTION 'Invalid student'; END IF;

  SELECT * INTO actor_profile FROM public.profiles WHERE id = actor;
  SELECT * INTO target_profile FROM public.profiles WHERE id = target_user_id;

  IF actor_profile.id IS NULL OR target_profile.id IS NULL
     OR actor_profile.verification_status <> 'verified'
     OR target_profile.verification_status <> 'verified'
     OR actor_profile.university_id IS NULL
     OR actor_profile.university_id <> target_profile.university_id
     OR NOT actor_profile.campus_connect_enabled
     OR NOT target_profile.campus_connect_enabled
     OR actor_profile.campus_connect_adult_confirmed_at IS NULL
     OR target_profile.campus_connect_adult_confirmed_at IS NULL
     OR NOT actor_profile.is_discoverable
     OR NOT target_profile.is_discoverable
  THEN RAISE EXCEPTION 'Campus Connect eligibility requirements are not met'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.student_blocks
    WHERE (blocker_id = actor AND blocked_id = target_user_id)
       OR (blocker_id = target_user_id AND blocked_id = actor)
  ) THEN RAISE EXCEPTION 'This connection is unavailable'; END IF;

  IF (SELECT count(*) FROM public.campus_connect_likes
      WHERE from_user_id = actor AND created_at > now() - interval '24 hours') >= 40
  THEN RAISE EXCEPTION 'Daily like limit reached'; END IF;

  INSERT INTO public.campus_connect_likes(from_user_id, to_user_id)
  VALUES (actor, target_user_id)
  ON CONFLICT DO NOTHING;

  IF EXISTS (
    SELECT 1 FROM public.campus_connect_likes
    WHERE from_user_id = target_user_id AND to_user_id = actor
  ) THEN
    low_id := LEAST(actor, target_user_id);
    high_id := GREATEST(actor, target_user_id);
    INSERT INTO public.campus_connect_matches(user_one_id, user_two_id, university_id)
    VALUES (low_id, high_id, actor_profile.university_id)
    ON CONFLICT (user_one_id, user_two_id) DO UPDATE
      SET status = 'active', matched_at = now(), ended_at = NULL
    RETURNING id INTO result_id;
    RETURN QUERY SELECT true, result_id;
  ELSE
    RETURN QUERY SELECT false, NULL::uuid;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_connect_unmatch(target_match_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE did_unmatch boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  UPDATE public.campus_connect_matches
  SET status = 'unmatched', ended_at = now()
  WHERE id = target_match_id
    AND status = 'active'
    AND auth.uid() IN (user_one_id, user_two_id);
  did_unmatch := FOUND;
  IF did_unmatch THEN
    DELETE FROM public.campus_connect_likes
    WHERE (from_user_id = auth.uid() AND to_user_id IN (
      SELECT CASE WHEN user_one_id = auth.uid() THEN user_two_id ELSE user_one_id END
      FROM public.campus_connect_matches WHERE id = target_match_id
    ))
    OR (to_user_id = auth.uid() AND from_user_id IN (
      SELECT CASE WHEN user_one_id = auth.uid() THEN user_two_id ELSE user_one_id END
      FROM public.campus_connect_matches WHERE id = target_match_id
    ));
  END IF;
  RETURN did_unmatch;
END;
$$;

REVOKE ALL ON FUNCTION public.campus_connect_like(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_like(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_unmatch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_unmatch(uuid) TO authenticated;

-- No direct client writes to likes or matches; the like/unmatch RPCs are the only mutation path.


-- Discovery returns only a minimal campus-scoped profile projection to an eligible
-- authenticated student. It never exposes incoming likes or users outside their university.
CREATE OR REPLACE FUNCTION public.campus_connect_discover(result_limit integer DEFAULT 20)
RETURNS TABLE (
  student_id uuid,
  display_name text,
  department text,
  study_year smallint,
  bio text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  actor_profile public.profiles%ROWTYPE;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO actor_profile FROM public.profiles WHERE id = actor;
  IF actor_profile.id IS NULL
     OR actor_profile.verification_status <> 'verified'
     OR NOT actor_profile.campus_connect_enabled
     OR actor_profile.campus_connect_adult_confirmed_at IS NULL
     OR actor_profile.university_id IS NULL
  THEN RAISE EXCEPTION 'Enable Campus Connect and complete student verification first'; END IF;

  RETURN QUERY
  SELECT p.id, p.display_name, p.department, p.study_year, p.bio
  FROM public.profiles p
  WHERE p.id <> actor
    AND p.university_id = actor_profile.university_id
    AND p.verification_status = 'verified'
    AND p.is_discoverable IS TRUE
    AND p.campus_connect_enabled IS TRUE
    AND p.campus_connect_adult_confirmed_at IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.student_blocks b
      WHERE (b.blocker_id = actor AND b.blocked_id = p.id)
         OR (b.blocker_id = p.id AND b.blocked_id = actor)
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.campus_connect_likes l
      WHERE l.from_user_id = actor AND l.to_user_id = p.id
    )
  ORDER BY p.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(result_limit, 20), 1), 40);
END;
$$;

-- Controlled message send path: active mutual match only, no block, bounded rate.
CREATE OR REPLACE FUNCTION public.campus_connect_send_message(target_match_id uuid, message_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  new_message_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF char_length(btrim(message_body)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Message must be between 1 and 2000 characters';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.campus_connect_matches m
    WHERE m.id = target_match_id
      AND m.status = 'active'
      AND actor IN (m.user_one_id, m.user_two_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.student_blocks b
        WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
           OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
      )
  ) THEN RAISE EXCEPTION 'Messaging is available only in an active, unblocked mutual match'; END IF;

  IF (SELECT count(*) FROM public.campus_connect_messages
      WHERE sender_id = actor AND created_at > now() - interval '5 minutes') >= 20
  THEN RAISE EXCEPTION 'Message rate limit reached'; END IF;

  INSERT INTO public.campus_connect_messages(match_id, sender_id, body)
  VALUES (target_match_id, actor, btrim(message_body))
  RETURNING id INTO new_message_id;
  RETURN new_message_id;
END;
$$;

REVOKE INSERT ON public.campus_connect_messages FROM authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_discover(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_discover(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.campus_connect_send_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campus_connect_send_message(uuid, text) TO authenticated;
