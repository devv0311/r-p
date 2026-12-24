-- Protected delivery contract and draft-only media authoring. No provider account,
-- storage objects, rights approval, public URL or publication enabled here.
begin;
alter table academy_private.lesson_media
  add column playback_policy text check (playback_policy in ('signed','public','drm')),
  add column verified_at timestamptz;
alter table academy_private.resources
  add column verified_at timestamptz;

-- Object names are opaque IDs, with a limited non-executable extension.
create function academy_private.valid_resource_key(p_course uuid,p_lesson uuid,p_resource uuid,p_key text)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(p_key ~ ('^'||p_course::text||'/'||p_lesson::text||'/'||p_resource::text||'[.](pdf|zip|txt|csv|png|jpg|jpeg|webp|docx|xlsx|pptx)$'),false)
$$;
create function academy_private.can_deliver_lesson(p_course_id uuid,p_lesson_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and academy_private.has_access(p_course_id) and exists (
    select 1 from public.academy_lessons l
    join public.academy_modules m on m.id=l.module_id and m.course_id=l.course_id
    join public.academy_courses c on c.id=l.course_id
    where l.id=p_lesson_id and l.course_id=p_course_id and l.is_published and m.is_published
      and c.status='published' and c.published_at<=now()
  )
$$;
create function academy_private.video_deliverable(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from academy_private.lesson_media m
    where m.lesson_id=p_lesson_id and m.provider='mux' and m.state='ready'
      and m.playback_policy='signed' and m.rights_approved and m.captions_ready
      and m.verified_at is not null and m.verified_at<=now()
      and m.provider_playback_id ~ '^[A-Za-z0-9_-]{8,128}$'
      and length(btrim(m.provider_asset_id))>0)
$$;
create function academy_private.resource_deliverable(p_resource_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from academy_private.resources r
    join public.academy_lessons l on l.id=r.lesson_id
    where r.id=p_resource_id and r.rights_approved and r.verified_at is not null and r.verified_at<=now()
      and academy_private.valid_resource_key(l.course_id,l.id,r.id,r.object_key))
$$;
-- Optional Storage RLS invokes this helper. Anonymous and unentitled requests
-- always return false. Staff membership alone never grants a learner download.
create function academy_private.can_read_resource_object(p_key text)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from academy_private.resources r join public.academy_lessons l on l.id=r.lesson_id
    where r.object_key=p_key and academy_private.resource_deliverable(r.id)
      and academy_private.can_deliver_lesson(l.course_id,l.id))
$$;
revoke all on function academy_private.valid_resource_key(uuid,uuid,uuid,text),
 academy_private.can_deliver_lesson(uuid,uuid),academy_private.video_deliverable(uuid),
 academy_private.resource_deliverable(uuid),academy_private.can_read_resource_object(text) from public,anon,authenticated;
grant execute on function academy_private.can_read_resource_object(text) to anon,authenticated;

-- Return display-only metadata; no provider IDs, storage keys or tokens on the UI.
create function public.academy_lesson_delivery_summary(p_course_id uuid,p_lesson_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not academy_private.can_deliver_lesson(p_course_id,p_lesson_id) then
    raise exception 'Lesson unavailable' using errcode='42501';
  end if;
  select jsonb_build_object(
    'video_ready',l.kind='video' and academy_private.video_deliverable(l.id),
    'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title) order by r.title,r.id)
      from academy_private.resources r where r.lesson_id=l.id and academy_private.resource_deliverable(r.id)),'[]'::jsonb)
  ) into result from public.academy_lessons l where l.id=p_lesson_id and l.course_id=p_course_id;
  return result;
end $$;

-- Scoped delivery target. Opaque IDs are not bearer credentials; signing or
-- authenticated Storage authorization is still mandatory. Called per request.
create function public.academy_lesson_delivery_target(p_course_id uuid,p_lesson_id uuid,p_kind text,p_resource_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not academy_private.can_deliver_lesson(p_course_id,p_lesson_id) then
    raise exception 'Lesson unavailable' using errcode='42501';
  end if;
  if p_kind='video' and p_resource_id is null then
    select jsonb_build_object('provider','mux','playback_id',m.provider_playback_id)
    into result from academy_private.lesson_media m join public.academy_lessons l on l.id=m.lesson_id
    where l.id=p_lesson_id and l.kind='video' and academy_private.video_deliverable(l.id);
  elsif p_kind='resource' and p_resource_id is not null then
    select jsonb_build_object('provider','supabase-storage','object_key',r.object_key)
    into result from academy_private.resources r
    where r.id=p_resource_id and r.lesson_id=p_lesson_id and academy_private.resource_deliverable(r.id);
  else
    raise exception 'Invalid delivery request' using errcode='22023';
  end if;
  return result;
end $$;

-- Staff prepare lesson metadata and transcript. No provider registration,
-- signed/public playback selection or rights approval is accepted from staff.
create function public.academy_staff_save_media_lesson(
 p_course_id uuid,p_module_id uuid,p_lesson_id uuid,p_kind text,
 p_title text,p_duration_seconds integer,p_transcript text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_position integer;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('video','resource') or p_title is null
    or length(btrim(p_title))=0 or length(p_title)>160 or p_duration_seconds is null
    or p_duration_seconds not between 1 and 86400 or p_transcript is null or length(p_transcript)>200000 then
    raise exception 'Invalid media lesson fields' using errcode='22023';
  end if;
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  perform 1 from public.academy_modules where id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft module unavailable' using errcode='42501'; end if;
  if p_lesson_id is null then
    select coalesce(max(position)+1,0) into v_position from public.academy_lessons where module_id=p_module_id;
    insert into public.academy_lessons(course_id,module_id,title,position,duration_seconds,kind,is_published,is_preview)
      values(p_course_id,p_module_id,btrim(p_title),v_position,p_duration_seconds,p_kind,false,false) returning id into v_id;
  else
    update public.academy_lessons set title=btrim(p_title),duration_seconds=p_duration_seconds
      where id=p_lesson_id and course_id=p_course_id and module_id=p_module_id and kind=p_kind and not is_published returning id into v_id;
    if not found then raise exception 'Draft media lesson unavailable' using errcode='42501'; end if;
  end if;
  insert into public.academy_lesson_content(lesson_id,course_id,transcript_text)
    values(v_id,p_course_id,nullif(btrim(p_transcript),''))
    on conflict(lesson_id) do update set transcript_text=excluded.transcript_text;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.media.draft_saved',v_id);
  return v_id;
end $$;

-- Staff may reserve a private attachment record only. Object path generated by
-- the database; verified storage upload and rights approval are separate trusted steps.
create function public.academy_staff_add_resource_draft(p_course_id uuid,p_lesson_id uuid,p_title text,p_extension text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r_id uuid:=gen_random_uuid();
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  if p_title is null or length(btrim(p_title))=0 or length(p_title)>180
     or p_extension is null or p_extension not in ('pdf','zip','txt','csv','png','jpg','jpeg','webp','docx','xlsx','pptx') then
    raise exception 'Invalid attachment fields' using errcode='22023';
  end if;
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  perform 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id and m.course_id=l.course_id
    where l.id=p_lesson_id and l.course_id=p_course_id and not l.is_published and not m.is_published;
  if not found then raise exception 'Draft lesson unavailable' using errcode='42501'; end if;
  insert into academy_private.resources(id,lesson_id,title,object_key,rights_approved,verified_at)
    values(r_id,p_lesson_id,btrim(p_title),p_course_id::text||'/'||p_lesson_id::text||'/'||r_id::text||'.'||p_extension,false,null);
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.resource.draft_added',r_id);
  return r_id;
end $$;
create function public.academy_staff_delivery_drafts(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  if not exists(select 1 from public.academy_courses where id=p_course_id and status='draft') then
    raise exception 'Draft unavailable' using errcode='42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('lesson_id',l.id,
    'video_ready',academy_private.video_deliverable(l.id),
    'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'ready',academy_private.resource_deliverable(r.id)) order by r.title,r.id)
      from academy_private.resources r where r.lesson_id=l.id),'[]'::jsonb)) order by l.id)
    from public.academy_lessons l where l.course_id=p_course_id),'[]'::jsonb);
end $$;

-- Mixed-kind reorder is independent from the previous text-only RPC.
create function public.academy_staff_move_lesson(p_course_id uuid,p_module_id uuid,p_lesson_id uuid,p_direction text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_pos integer; neighbor_id uuid; neighbor_pos integer; neighbor_published boolean; temp_pos bigint;
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  if p_direction is null or p_direction not in ('up','down') then raise exception 'Invalid direction' using errcode='22023'; end if;
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  perform 1 from public.academy_modules where id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft module unavailable' using errcode='42501'; end if;
  select position into current_pos from public.academy_lessons where id=p_lesson_id and module_id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft lesson unavailable' using errcode='42501'; end if;
  select id,position,is_published into neighbor_id,neighbor_pos,neighbor_published from public.academy_lessons where module_id=p_module_id and course_id=p_course_id
    and ((p_direction='up' and position<current_pos) or (p_direction='down' and position>current_pos))
    order by case when p_direction='up' then position end desc,position asc limit 1 for update;
  if not found then return false; end if;
  if neighbor_published then raise exception 'Cannot move published lesson' using errcode='42501'; end if;
  select max(position)::bigint+1 into temp_pos from public.academy_lessons where module_id=p_module_id;
  if temp_pos>2147483647 then raise exception 'Invalid curriculum ordering'; end if;
  update public.academy_lessons set position=temp_pos::int where id=p_lesson_id;
  update public.academy_lessons set position=current_pos where id=neighbor_id;
  update public.academy_lessons set position=neighbor_pos where id=p_lesson_id;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.lesson.draft_moved',p_lesson_id);
  return true;
end $$;

-- Progress is learner self-report (not a proctored completion or certificate).
-- Bound positions to stored duration; no direct table write is restored.
create function public.academy_save_video_progress(p_course_id uuid,p_lesson_id uuid,p_position integer,p_completed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare duration integer; position integer;
begin
  if not academy_private.can_deliver_lesson(p_course_id,p_lesson_id) or not academy_private.video_deliverable(p_lesson_id) then
    raise exception 'Lesson unavailable' using errcode='42501';
  end if;
  select duration_seconds into duration from public.academy_lessons where id=p_lesson_id and course_id=p_course_id and kind='video';
  if not found or duration is null or p_position is null or p_position not between 0 and 86400 or p_completed is null then
    raise exception 'Invalid video progress' using errcode='22023';
  end if;
  position:=least(p_position,duration);
  if p_completed and position<greatest(duration-5,1) then raise exception 'Incomplete video position' using errcode='22023'; end if;
  insert into public.academy_progress(user_id,lesson_id,course_id,position_seconds,completed_at,updated_at)
    values(auth.uid(),p_lesson_id,p_course_id,position,case when p_completed then now() else null end,now())
    on conflict(user_id,lesson_id) do update set position_seconds=excluded.position_seconds,
      completed_at=coalesce(public.academy_progress.completed_at,excluded.completed_at),updated_at=excluded.updated_at;
end $$;
create function public.academy_complete_resource_lesson(p_course_id uuid,p_lesson_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare duration integer;
begin
  if not academy_private.can_deliver_lesson(p_course_id,p_lesson_id) then raise exception 'Lesson unavailable' using errcode='42501'; end if;
  select coalesce(duration_seconds,0) into duration from public.academy_lessons l where l.id=p_lesson_id and l.course_id=p_course_id and l.kind='resource'
    and exists(select 1 from academy_private.resources r where r.lesson_id=l.id and academy_private.resource_deliverable(r.id));
  if not found then raise exception 'Resource unavailable' using errcode='42501'; end if;
  insert into public.academy_progress(user_id,lesson_id,course_id,position_seconds,completed_at,updated_at)
    values(auth.uid(),p_lesson_id,p_course_id,duration,now(),now())
    on conflict(user_id,lesson_id) do update set position_seconds=excluded.position_seconds,
      completed_at=coalesce(public.academy_progress.completed_at,excluded.completed_at),updated_at=excluded.updated_at;
end $$;
revoke all on function public.academy_lesson_delivery_summary(uuid,uuid),
 public.academy_lesson_delivery_target(uuid,uuid,text,uuid),
 public.academy_staff_save_media_lesson(uuid,uuid,uuid,text,text,integer,text),
 public.academy_staff_add_resource_draft(uuid,uuid,text,text),public.academy_staff_delivery_drafts(uuid),
 public.academy_staff_move_lesson(uuid,uuid,uuid,text),public.academy_save_video_progress(uuid,uuid,integer,boolean),
 public.academy_complete_resource_lesson(uuid,uuid) from public,anon,authenticated;
grant execute on function public.academy_lesson_delivery_summary(uuid,uuid),
 public.academy_lesson_delivery_target(uuid,uuid,text,uuid),
 public.academy_staff_save_media_lesson(uuid,uuid,uuid,text,text,integer,text),
 public.academy_staff_add_resource_draft(uuid,uuid,text,text),public.academy_staff_delivery_drafts(uuid),
 public.academy_staff_move_lesson(uuid,uuid,uuid,text),public.academy_save_video_progress(uuid,uuid,integer,boolean),
 public.academy_complete_resource_lesson(uuid,uuid) to authenticated;
-- Readiness must include actual provider verification and signed-only policy.
create function academy_private.draft_readiness(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  course_row public.academy_courses%rowtype;
  module_count integer; lesson_count integer; empty_modules integer;
  incomplete_text integer; incomplete_video integer; incomplete_resource integer;
  unapproved_resources integer; missing_durations integer; active_prices integer;
begin
  select * into course_row from public.academy_courses where id=p_course_id and status='draft';
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;

  select count(*) into module_count from public.academy_modules where course_id=p_course_id;
  select count(*) into lesson_count from public.academy_lessons where course_id=p_course_id;
  select count(*) into empty_modules from public.academy_modules m
    where m.course_id=p_course_id and not exists (
      select 1 from public.academy_lessons l where l.module_id=m.id and l.course_id=m.course_id);
  select count(*) into incomplete_text from public.academy_lessons l
    where l.course_id=p_course_id and l.kind='text' and not exists (
      select 1 from public.academy_lesson_content c where c.lesson_id=l.id and c.course_id=l.course_id
        and length(btrim(c.body_text))>0);
  select count(*) into incomplete_video from public.academy_lessons l
    where l.course_id=p_course_id and l.kind='video' and not academy_private.video_deliverable(l.id);
  select count(*) into incomplete_resource from public.academy_lessons l
    where l.course_id=p_course_id and l.kind='resource' and not exists (
      select 1 from academy_private.resources r where r.lesson_id=l.id and academy_private.resource_deliverable(r.id));
  select count(*) into unapproved_resources from academy_private.resources r
    join public.academy_lessons l on l.id=r.lesson_id
    where l.course_id=p_course_id and not academy_private.resource_deliverable(r.id);
  select count(*) into missing_durations from public.academy_lessons
    where course_id=p_course_id and duration_seconds is null;
  select count(*) into active_prices from public.academy_prices where course_id=p_course_id and active;

  -- Return counts only. Provider pointers, private paths, and audit records remain private.
  return jsonb_build_object(
    'overview_ready', length(btrim(course_row.summary))>0 and length(btrim(course_row.description))>0 and course_row.level is not null,
    'module_count',module_count,'lesson_count',lesson_count,'empty_modules',empty_modules,
    'incomplete_text',incomplete_text,'incomplete_video',incomplete_video,'incomplete_resource',incomplete_resource,
    'unapproved_resources',unapproved_resources,'missing_durations',missing_durations,'active_prices',active_prices
  );
end $$;
revoke all on function academy_private.draft_readiness(uuid) from public,anon,authenticated;
create or replace function public.academy_staff_draft_readiness(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  return academy_private.draft_readiness(p_course_id);
end $$;
commit;
