BEGIN;
CREATE TABLE public.community_album_items (
 post_id uuid NOT NULL REFERENCES public.campus_community_posts(id) ON DELETE CASCADE,
 position smallint NOT NULL CHECK(position BETWEEN 1 AND 10),
 media_path text NOT NULL, PRIMARY KEY(post_id,position), UNIQUE(post_id,media_path)
);
CREATE TABLE public.community_story_views (
 viewer uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 story_id uuid NOT NULL REFERENCES public.campus_stories(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, PRIMARY KEY(viewer,story_id)
);
ALTER TABLE public.community_album_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_story_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_album_items, public.community_story_views FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.create_community_album(p_caption text,p_paths text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE uid uuid:=auth.uid(); pid uuid; path text;
BEGIN
 IF uid IS NULL OR NOT public.can_publish_campus_community(uid) THEN RAISE insufficient_privilege; END IF;
 IF cardinality(p_paths) IS NULL OR cardinality(p_paths) NOT BETWEEN 2 AND 10 OR array_ndims(p_paths)<>1
   OR array_lower(p_paths,1)<>1 OR p_paths[1] NOT LIKE uid::text||'/feeda11b-%'
   OR cardinality(p_paths)<>(SELECT count(DISTINCT x) FROM unnest(p_paths) x) THEN RAISE EXCEPTION 'Invalid album'; END IF;
 FOREACH path IN ARRAY p_paths LOOP
   IF path !~ ('^'||uid::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|mp4)$')
    OR NOT EXISTS(SELECT FROM storage.objects o WHERE o.bucket_id='campus-community' AND o.name=path)
    THEN RAISE EXCEPTION 'Invalid album upload'; END IF;
 END LOOP;
 pid:=public.create_campus_community_post_with_attachment(p_caption,p_paths[1],CASE WHEN right(p_paths[1],4)='.mp4' THEN 'video' ELSE 'image' END,NULL,NULL,NULL);
 INSERT INTO public.community_album_items SELECT pid,ord,path_value FROM unnest(p_paths) WITH ORDINALITY AS items(path_value,ord);
 RETURN pid;
END $$;
CREATE FUNCTION public.read_community_album(p_id uuid) RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT i.media_path FROM public.community_album_items i WHERE i.post_id=p_id
 AND EXISTS(SELECT FROM public.get_campus_community_post(p_id)) ORDER BY position
$$;
CREATE FUNCTION public.my_viewed_stories() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT story_id FROM public.community_story_views WHERE viewer=auth.uid() AND expires_at>now()
$$;
CREATE FUNCTION public.mark_story_viewed(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 DELETE FROM public.community_story_views WHERE viewer=auth.uid() AND expires_at<=now();
 INSERT INTO public.community_story_views(viewer,story_id,expires_at)
 SELECT auth.uid(),id,expires_at FROM public.active_campus_stories(p_id) WHERE NOT mine
 ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.create_community_album(text,text[]),public.read_community_album(uuid),public.my_viewed_stories(),public.mark_story_viewed(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_community_album(text,text[]),public.my_viewed_stories(),public.mark_story_viewed(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_community_album(uuid) TO anon,authenticated;
COMMIT;
