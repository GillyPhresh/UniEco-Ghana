-- Run inside a local rollback transaction after the migration.
DO $$
DECLARE caller uuid:=gen_random_uuid(); vendor uuid:=gen_random_uuid();
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES(caller,caller::text||'@example.invalid','{}'),(vendor,vendor::text||'@example.invalid','{}');
 UPDATE public.profiles SET role_id=4,status='active',is_active=true,public_nickname='Fixture Erilove' WHERE id=vendor;
 UPDATE public.profiles SET status='active',is_active=true WHERE id=caller;
 PERFORM set_config('request.jwt.claim.sub',caller::text,true);
 IF NOT EXISTS(SELECT FROM public.search_message_contacts('erilo',12) c WHERE c.id=vendor AND c.kind='business') THEN RAISE EXCEPTION 'Vendor without storefront missing'; END IF;
 INSERT INTO public.blocked_users(blocker_id,blocked_id) VALUES(vendor,caller);
 IF EXISTS(SELECT FROM public.search_message_contacts('erilo',12) c WHERE c.id=vendor) THEN RAISE EXCEPTION 'Blocked vendor visible'; END IF;
END $$;
