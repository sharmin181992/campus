-- Optimize RLS auth lookups and correct tenant-scope predicates.
-- This migration is already applied to the connected Campus Supabase project.
DO $$
DECLARE p record; new_qual text; new_check text; stmt text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (coalesce(qual,'') LIKE '%auth.uid()%' OR coalesce(with_check,'') LIKE '%auth.uid()%')
  LOOP
    new_qual := CASE WHEN p.qual IS NULL THEN NULL ELSE replace(p.qual, 'auth.uid()', '(select auth.uid())') END;
    new_check := CASE WHEN p.with_check IS NULL THEN NULL ELSE replace(p.with_check, 'auth.uid()', '(select auth.uid())') END;
    stmt := format('ALTER POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
    IF new_qual IS NOT NULL THEN stmt := stmt || format(' USING (%s)', new_qual); END IF;
    IF new_check IS NOT NULL THEN stmt := stmt || format(' WITH CHECK (%s)', new_check); END IF;
    EXECUTE stmt;
  END LOOP;
END $$;

DROP POLICY IF EXISTS "campus admins can read all universities" ON public.universities;
ALTER POLICY "active universities are publicly discoverable"
  ON public.universities
  USING (
    active
    OR private.is_campus_staff((select auth.uid()), id, ARRAY['admin'::public.campus_staff_role])
  );

ALTER POLICY "verified students create campus conversations"
  ON public.conversations
  WITH CHECK (
    created_by = (select auth.uid())
    AND private.is_campus_member((select auth.uid()), university_id)
    AND (
      post_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.campus_posts p
        WHERE p.id = post_id AND p.university_id = conversations.university_id
      )
    )
    AND (
      (kind = 'direct' AND study_group_id IS NULL)
      OR EXISTS (
        SELECT 1 FROM public.study_groups g
        WHERE g.id = study_group_id
          AND g.university_id = conversations.university_id
          AND EXISTS (
            SELECT 1 FROM public.study_group_members gm
            WHERE gm.group_id = g.id AND gm.user_id = (select auth.uid())
          )
      )
    )
  );

ALTER POLICY "students submit same campus reports"
  ON public.reports
  WITH CHECK (
    reporter_id = (select auth.uid())
    AND status = 'pending'
    AND private.is_campus_member((select auth.uid()), university_id)
    AND (
      EXISTS (
        SELECT 1 FROM public.campus_posts p
        WHERE p.id = target_post_id AND p.university_id = reports.university_id
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles target
        WHERE target.id = target_user_id
          AND target.university_id = reports.university_id
          AND target.id <> (select auth.uid())
      )
    )
  );

ALTER POLICY "verified requesters review accepted tutoring"
  ON public.tutor_reviews
  WITH CHECK (
    reviewer_id = (select auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.tutoring_requests tr
      JOIN public.campus_posts p ON p.id = tr.post_id
      WHERE tr.id = tutoring_request_id
        AND tr.requester_id = (select auth.uid())
        AND tr.tutor_id = tutor_reviews.tutor_id
        AND tr.status = 'accepted'
        AND private.is_campus_member((select auth.uid()), p.university_id)
        AND NOT private.is_blocked_between((select auth.uid()), tutor_reviews.tutor_id)
    )
  );

ALTER POLICY "students create own verification requests"
  ON public.verification_requests
  WITH CHECK (
    user_id = (select auth.uid())
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND p.university_id = verification_requests.university_id
        AND p.verification_status IN ('pending', 'rejected')
    )
    AND (
      (method = 'university_email'
        AND private.is_allowed_university_email(university_id, student_email))
      OR
      (method = 'student_id'
        AND (storage.foldername(document_path))[1] = (select auth.uid())::text)
    )
  );
