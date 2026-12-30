-- Campus Connect RPC hardening.
-- Every SECURITY DEFINER function uses schema-qualified application objects.
-- An empty search_path prevents object-shadowing through writable schemas.
ALTER FUNCTION public.campus_connect_like(uuid) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_unmatch(uuid) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_discover(integer) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_send_message(uuid, text) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_set_preferences(boolean, boolean, boolean, text, text) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_pass(uuid) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_block(uuid) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_propose_meeting(uuid, text, text, timestamptz, text) SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_respond_meeting(uuid, text) SET search_path = auth, pg_catalog;
