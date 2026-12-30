-- Keep RLS policy helpers outside the exposed PostgREST schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
alter function public.is_allowed_university_email(uuid, text) set schema private;
alter function public.is_blocked_between(uuid, uuid) set schema private;
alter function public.is_campus_member(uuid, uuid) set schema private;
alter function public.is_campus_staff(uuid, uuid, public.campus_staff_role[]) set schema private;
alter function public.is_conversation_member(uuid, uuid) set schema private;
