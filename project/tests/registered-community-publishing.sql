-- Disposable local fixture; caller runs this inside a rolled-back transaction.
-- Stub registration completion only; run real publishing, ownership and story RPCs.
CREATE OR REPLACE FUNCTION public.registration_account_state(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('role',r.name,'allowed',true,'buyer_restricted',r.name='student',
   'status','paid') FROM public.profiles p JOIN public.user_roles r ON r.id=p.role_id WHERE p.id=p_user_id
$$;
INSERT INTO public.user_roles(id,name) VALUES(2,'student'),(4,'external_vendor'),(7,'university_admin') ON CONFLICT DO NOTHING;
DO $$
DECLARE uid uuid; campus uuid; role_no integer; sid uuid; pid uuid;
BEGIN
 INSERT INTO public.universities(name,short_name,slug,official_name) VALUES('Demo campus','Demo','test-publishing','Demo campus') RETURNING id INTO campus;
 FOREACH role_no IN ARRAY ARRAY[4,7,2] LOOP
   uid:=gen_random_uuid();
   INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES(uid,uid::text||'@example.invalid','{}');
   UPDATE public.profiles SET role_id=role_no,is_active=true,status='active' WHERE id=uid;
   PERFORM set_config('request.jwt.claim.sub',uid::text,true);
   IF role_no=7 THEN
     IF public.can_publish_campus_community(uid) THEN RAISE EXCEPTION 'Unassigned administrator admitted'; END IF;
     INSERT INTO public.university_admin_assignments(user_id,university_id) VALUES(uid,campus);
   END IF;
   IF role_no=2 THEN
     IF public.can_publish_campus_community(uid) THEN RAISE EXCEPTION 'Buyer admitted'; END IF;
     CONTINUE;
   END IF;
   IF public.get_my_registration_access()->>'can_publish' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Composer missing'; END IF;
   pid:=public.create_campus_community_post_with_attachment('Fixture post',NULL,NULL,NULL,NULL,NULL);
   sid:=public.reserve_campus_story('Fixture story','text');
   PERFORM public.publish_campus_story(sid);
   IF NOT EXISTS(SELECT FROM public.campus_community_posts WHERE id=pid AND author_id=uid) OR
      NOT EXISTS(SELECT FROM public.active_campus_stories(sid) WHERE mine) THEN RAISE EXCEPTION 'Publication missing'; END IF;
 END LOOP;
END $$;
