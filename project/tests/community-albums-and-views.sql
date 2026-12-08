-- Run after registered-community-publishing.sql in the same local rollback fixture.
INSERT INTO storage.buckets(id,name) VALUES('campus-community','campus-community') ON CONFLICT DO NOTHING;
DO $$
DECLARE uid uuid; viewer uuid; paths text[]; pid uuid; sid uuid; before_count int;
BEGIN
 SELECT id INTO STRICT uid FROM public.profiles WHERE role_id=4;
 SELECT id INTO STRICT viewer FROM public.profiles WHERE role_id=7;
 PERFORM set_config('request.jwt.claim.sub',uid::text,true);
 paths:=ARRAY[uid::text||'/feeda11b-1111-4111-8111-111111111111.jpg',uid::text||'/'||gen_random_uuid()::text||'.mp4'];
 INSERT INTO storage.objects(bucket_id,name) SELECT 'campus-community',p FROM unnest(paths) p;
 pid:=public.create_community_album('Mixed album',paths);
 IF ARRAY(SELECT public.read_community_album(pid)) IS DISTINCT FROM paths THEN RAISE EXCEPTION 'Slide order mismatch'; END IF;
 SELECT count(*) INTO before_count FROM public.campus_community_posts;
 BEGIN
   PERFORM public.create_community_album('Wrong owner',ARRAY[paths[1],viewer::text||'/'||gen_random_uuid()::text||'.mp4']);
   RAISE EXCEPTION 'Invalid media accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Invalid album upload' THEN RAISE; END IF;
 END;
 IF before_count<>(SELECT count(*) FROM public.campus_community_posts) THEN RAISE EXCEPTION 'Partial album published'; END IF;
 SELECT id INTO STRICT sid FROM public.campus_stories WHERE author_id=uid;
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 PERFORM public.mark_story_viewed(sid); PERFORM public.mark_story_viewed(sid);
 IF ARRAY(SELECT public.my_viewed_stories()) IS DISTINCT FROM ARRAY[sid] THEN RAISE EXCEPTION 'View not recorded once'; END IF;
 PERFORM set_config('request.jwt.claim.sub',uid::text,true);
 IF EXISTS(SELECT FROM public.my_viewed_stories()) THEN RAISE EXCEPTION 'Viewer state leaked'; END IF;
END $$;
