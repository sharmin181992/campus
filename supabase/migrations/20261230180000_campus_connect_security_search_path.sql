-- All SECURITY DEFINER Campus Connect RPCs use a minimal trusted search_path.
-- Application relations are schema-qualified in their function bodies.
ALTER FUNCTION public.campus_connect_block(uuid)
  SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_discover(integer)
  SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_like(uuid)
  SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_pass(uuid)
  SET search_path = auth, pg_catalog;
ALTER FUNCTION public.campus_connect_set_preferences(boolean, boolean, boolean, text, text)
  SET search_path = auth, pg_catalog;
