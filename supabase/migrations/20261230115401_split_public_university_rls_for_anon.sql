-- Keep anonymous public activity reads independent from private staff helpers.
-- The anon policy must never invoke a helper that is executable only by authenticated users.
DROP POLICY IF EXISTS "active universities are publicly discoverable" ON public.universities;
CREATE POLICY "active universities are publicly discoverable"
  ON public.universities FOR SELECT TO anon
  USING (active IS TRUE);
CREATE POLICY "authenticated users read active universities and campus admins read all"
  ON public.universities FOR SELECT TO authenticated
  USING (
    active IS TRUE
    OR private.is_campus_staff((select auth.uid()), id, ARRAY['admin'::public.campus_staff_role])
  );
