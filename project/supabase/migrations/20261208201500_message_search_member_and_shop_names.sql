BEGIN;
CREATE OR REPLACE FUNCTION public.search_message_contacts(p_query text,p_limit integer DEFAULT 12)
RETURNS TABLE (id uuid,full_name text,avatar_url text,kind text,subtitle text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog,public AS $$
DECLARE caller uuid:=auth.uid(); term text:=lower(btrim(p_query));
BEGIN
 IF caller IS NULL OR NOT EXISTS(SELECT FROM public.profiles p WHERE p.id=caller AND p.is_active AND p.status='active')
 THEN RAISE insufficient_privilege; END IF;
 IF length(coalesce(term,'')) NOT BETWEEN 2 AND 128 THEN RETURN; END IF;
 RETURN QUERY WITH candidates AS (
 SELECT p.id AS uid,public.public_profile_display_name(p.id) AS person,p.avatar_url AS photo,p.role_id AS role,
 shop.business_name AS shopname,shop.logo_url AS logo
 FROM public.profiles p LEFT JOIN LATERAL (
 SELECT v.business_name,v.logo_url FROM public.vendors v WHERE v.owner_id=p.id AND v.is_active
 ORDER BY (strpos(lower(v.business_name),term)>0) DESC NULLS LAST,v.id LIMIT 1
 ) shop ON true
 WHERE p.id<>caller AND p.is_active AND p.status='active' AND (p.role_id IN (2,3,4,7) OR shop.business_name IS NOT NULL)
 AND NOT EXISTS(SELECT FROM public.blocked_users b WHERE (b.blocker_id=caller AND b.blocked_id=p.id) OR (b.blocker_id=p.id AND b.blocked_id=caller))
 AND NOT EXISTS(SELECT FROM public.account_restrictions r WHERE r.user_id=p.id AND r.is_active AND (r.ends_at IS NULL OR r.ends_at>now()))
 ), matches AS (
 SELECT c.*, coalesce(nullif(c.shopname,''),c.person) AS display FROM candidates c
 WHERE strpos(lower(c.shopname),term)>0 OR (c.person NOT IN ('UniEco user','Unnamed user') AND strpos(lower(c.person),term)>0)
 )
 SELECT m.uid,m.display,coalesce(m.logo,m.photo),CASE WHEN m.shopname IS NOT NULL OR m.role IN (3,4) THEN 'business' ELSE 'student' END,
 CASE WHEN m.shopname IS NOT NULL THEN 'Business' WHEN m.role IN (3,4) THEN 'Vendor' WHEN m.role=7 THEN 'University administrator' ELSE 'Student' END
 FROM matches m ORDER BY (lower(m.display)=term) DESC,lower(m.display),m.uid LIMIT least(greatest(coalesce(p_limit,12),1),20);
END $$;
REVOKE ALL ON FUNCTION public.search_message_contacts(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.search_message_contacts(text,integer) TO authenticated;
COMMIT;
