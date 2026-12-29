-- Restrict exposed SECURITY DEFINER helpers and trigger-only functions.
revoke all on function public.is_allowed_university_email(uuid, text) from public, anon;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon;
revoke all on function public.is_campus_member(uuid, uuid) from public, anon;
revoke all on function public.is_campus_staff(uuid, uuid, public.campus_staff_role[]) from public, anon;
revoke all on function public.is_conversation_member(uuid, uuid) from public, anon;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.create_study_group_for_post() from public, anon, authenticated;
revoke all on function public.notify_conversation_message() from public, anon, authenticated;
revoke all on function public.notify_post_reply() from public, anon, authenticated;
revoke all on function public.notify_tutoring_request() from public, anon, authenticated;
revoke all on function public.protect_profile_verification_fields() from public, anon, authenticated;
revoke all on function public.protect_verification_request_updates() from public, anon, authenticated;
revoke all on function public.sync_profile_verification_status() from public, anon, authenticated;
revoke all on function public.sync_study_group_status() from public, anon, authenticated;
revoke all on function public.validate_student_block() from public, anon, authenticated;
