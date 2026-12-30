-- Cover Campus Connect foreign keys used for joins and parent-row deletes.
CREATE INDEX IF NOT EXISTS campus_connect_matches_university_idx
  ON public.campus_connect_matches (university_id);
CREATE INDEX IF NOT EXISTS campus_connect_messages_sender_idx
  ON public.campus_connect_messages (sender_id);
CREATE INDEX IF NOT EXISTS campus_connect_passes_to_user_idx
  ON public.campus_connect_passes (to_user_id);
CREATE INDEX IF NOT EXISTS campus_connect_meeting_plans_proposed_by_idx
  ON public.campus_connect_meeting_plans (proposed_by);
CREATE INDEX IF NOT EXISTS campus_connect_meeting_plans_responded_by_idx
  ON public.campus_connect_meeting_plans (responded_by);

-- Evaluate auth.uid() once per statement rather than once per meeting-plan row.
DROP POLICY IF EXISTS "active unblocked matched students read meeting plans"
  ON public.campus_connect_meeting_plans;
CREATE POLICY "active unblocked matched students read meeting plans"
  ON public.campus_connect_meeting_plans FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.campus_connect_matches m
    WHERE m.id = match_id
      AND m.status = 'active'
      AND (select auth.uid()) IN (m.user_one_id, m.user_two_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.student_blocks b
        WHERE (b.blocker_id = m.user_one_id AND b.blocked_id = m.user_two_id)
           OR (b.blocker_id = m.user_two_id AND b.blocked_id = m.user_one_id)
      )
  ));
