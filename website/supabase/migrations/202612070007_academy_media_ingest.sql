-- Candidate ingestion workflow. No provider contacts, approval or credentials seeded.
begin;
create table academy_private.media_ingest_control (
 singleton boolean primary key default true check(singleton),
 video_enabled boolean not null default false,
 resource_enabled boolean not null default false,
 allow_live_video boolean not null default false,
 capability_hash bytea check(octet_length(capability_hash)=32),
 check(not video_enabled or capability_hash is not null)
);
insert into academy_private.media_ingest_control(singleton) values(true);
create table academy_private.video_uploads (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null unique references public.academy_lessons(id),
 started_by uuid not null references auth.users(id),
 test_asset boolean not null,
 provider_upload_id text unique check(provider_upload_id ~ '^[A-Za-z0-9_-]{8,128}$'),
 state text not null default 'reserved' check(state in ('reserved','waiting','processing','ready','failed','blocked')),
 asset_id text unique check(asset_id ~ '^[A-Za-z0-9_-]{8,128}$'),
 playback_id text check(playback_id ~ '^[A-Za-z0-9_-]{8,128}$'),
 duration_seconds integer check(duration_seconds between 1 and 86400),
 captions_ready boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(state<>'ready' or (asset_id is not null and playback_id is not null and duration_seconds is not null))
);
create table academy_private.resource_uploads (
 resource_id uuid primary key references academy_private.resources(id),
 started_by uuid not null references auth.users(id),
 grant_until timestamptz not null,
 created_at timestamptz not null default now()
);
alter table academy_private.media_ingest_control enable row level security;
alter table academy_private.video_uploads enable row level security;
alter table academy_private.resource_uploads enable row level security;
revoke all on academy_private.media_ingest_control,academy_private.video_uploads,academy_private.resource_uploads from public,anon,authenticated;
grant all on academy_private.media_ingest_control,academy_private.video_uploads,academy_private.resource_uploads to service_role;

-- Course lock serializes release and ingestion. No unreviewed edits to public courses.
create function academy_private.lock_ingest_lesson(p_course uuid,p_lesson uuid,p_video boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.academy_courses where id=p_course and status='draft' for update;
 if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
 perform 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id and m.course_id=l.course_id
 where l.id=p_lesson and l.course_id=p_course and not l.is_published and not m.is_published
 and (not p_video or l.kind='video') for update of l;
 if not found then raise exception 'Draft lesson unavailable' using errcode='42501'; end if;
end $$;
create function academy_private.require_media_capability(p_capability text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_capability is null or p_capability !~ '^[0-9a-f]{64}$' or not exists(
   select 1 from academy_private.media_ingest_control where singleton and video_enabled
   and capability_hash=sha256(convert_to(p_capability,'UTF8'))) then
   raise exception 'Ingest unavailable' using errcode='42501';
 end if;
end $$;

-- Staff may reserve one upload per draft lesson; no automatic retry on an
-- ambiguous provider create failure. Operator must reconcile such reservations.
create function public.academy_staff_reserve_video_upload(p_course uuid,p_lesson uuid,p_test boolean,p_capability text)
returns uuid language plpgsql security definer set search_path='' as $$
declare job uuid;
begin
 if not academy_private.is_admin() or p_test is null then raise exception 'Staff required' using errcode='42501'; end if;
 perform academy_private.require_media_capability(p_capability);
 perform 1 from academy_private.media_ingest_control where singleton and video_enabled and (p_test or allow_live_video) for update;
 if not found then raise exception 'Video ingest disabled' using errcode='42501'; end if;
 perform academy_private.lock_ingest_lesson(p_course,p_lesson,true);
 if exists(select 1 from academy_private.lesson_media where lesson_id=p_lesson)
 or exists(select 1 from academy_private.video_uploads where lesson_id=p_lesson) then
 raise exception 'Existing upload requires reconciliation' using errcode='22023'; end if;
 if (select count(*) from academy_private.video_uploads where created_at>now()-interval '1 day')>=20 then
 raise exception 'Daily ingest limit reached' using errcode='22023'; end if;
 insert into academy_private.video_uploads(lesson_id,started_by,test_asset) values(p_lesson,auth.uid(),p_test) returning id into job;
 insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.video.upload_reserved',job);
 return job;
end $$;
create function public.academy_staff_video_upload_status(p_course uuid,p_lesson uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not academy_private.is_admin() or not exists(select 1 from public.academy_lessons l join public.academy_courses c on c.id=l.course_id
 where l.id=p_lesson and l.course_id=p_course and c.status='draft' and not l.is_published and l.kind='video') then
 raise exception 'Draft unavailable' using errcode='42501'; end if;
 return (select jsonb_build_object('job',id,'state',state,'captions',captions_ready,'test',test_asset,'bound',provider_upload_id is not null)
 from academy_private.video_uploads where lesson_id=p_lesson);
end $$;

-- A narrow, separately configured adapter capability, never a service-role key.
-- Lookup returns only bound identifiers; no general database privileges.
create function public.academy_media_lookup(p_capability text,p_job uuid,p_upload text,p_asset text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform academy_private.require_media_capability(p_capability);
 if num_nonnulls(p_job,p_upload,p_asset)<>1 then raise exception 'Invalid lookup' using errcode='22023'; end if;
 return (select jsonb_build_object('job',v.id,'upload',v.provider_upload_id,'test',v.test_asset)
 from academy_private.video_uploads v join public.academy_lessons l on l.id=v.lesson_id join public.academy_courses c on c.id=l.course_id
 where c.status='draft' and not l.is_published and v.provider_upload_id is not null
 and ((p_job is not null and v.id=p_job) or (p_upload is not null and v.provider_upload_id=p_upload) or (p_asset is not null and v.asset_id=p_asset)));
end $$;

create function public.academy_media_bind_upload(p_capability text,p_job uuid,p_upload text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v academy_private.video_uploads%rowtype; c uuid;
begin
 perform academy_private.require_media_capability(p_capability);
 if p_upload is null or p_upload !~ '^[A-Za-z0-9_-]{8,128}$' then raise exception 'Invalid upload' using errcode='22023'; end if;
 select l.course_id into c from academy_private.video_uploads j join public.academy_lessons l on l.id=j.lesson_id where j.id=p_job;
 if not found then raise exception 'Upload unavailable' using errcode='42501'; end if;
 select * into v from academy_private.video_uploads where id=p_job;
 perform academy_private.lock_ingest_lesson(c,v.lesson_id,true);
 select * into v from academy_private.video_uploads where id=p_job for update;
 if v.provider_upload_id=p_upload then return true; end if;
 if v.state<>'reserved' or v.provider_upload_id is not null then raise exception 'Upload already bound' using errcode='22023'; end if;
 update academy_private.video_uploads set provider_upload_id=p_upload,state='waiting',updated_at=now() where id=p_job;
 return true;
end $$;

-- Adapter must first verify the authoritative upload and asset using the provider
-- API. It cannot approve rights or make test assets deliverable.
create function public.academy_media_record_snapshot(p_capability text,p_job uuid,p_upload text,p_test boolean,p_state text,
 p_asset text,p_playback text,p_duration integer,p_captions boolean)
returns text language plpgsql security definer set search_path='' as $$
declare v academy_private.video_uploads%rowtype; c uuid; changed boolean;
begin
 perform academy_private.require_media_capability(p_capability);
 if p_state is null or p_state not in ('waiting','processing','ready','blocked','failed') or p_test is null or p_captions is null
 or (p_asset is not null and p_asset !~ '^[A-Za-z0-9_-]{8,128}$')
 or (p_playback is not null and p_playback !~ '^[A-Za-z0-9_-]{8,128}$')
 or (p_state='ready' and (p_asset is null or p_playback is null or p_duration is null or p_duration not between 1 and 86400))
 or (p_state<>'ready' and (p_playback is not null or p_duration is not null or p_captions))
 then raise exception 'Invalid snapshot' using errcode='22023'; end if;
 select * into v from academy_private.video_uploads where id=p_job;
 if not found then raise exception 'Upload unavailable' using errcode='42501'; end if;
 select course_id into c from public.academy_lessons where id=v.lesson_id;
 perform academy_private.lock_ingest_lesson(c,v.lesson_id,true);
 select * into v from academy_private.video_uploads where id=p_job for update;
 if v.provider_upload_id is null or v.provider_upload_id is distinct from p_upload or v.test_asset is distinct from p_test
 or (v.asset_id is not null and p_asset is not null and v.asset_id<>p_asset) then raise exception 'Upload identity mismatch' using errcode='22023'; end if;
 -- Never accept delayed nonterminal observations over processing/ready/failure.
 if v.state in ('ready','blocked','failed') and p_state in ('waiting','processing') or v.state='processing' and p_state='waiting' then return v.state; end if;
 if v.state in ('blocked','failed') and p_state='ready' then return v.state; end if;
 changed:=v.state is distinct from p_state or v.asset_id is distinct from coalesce(p_asset,v.asset_id)
 or v.playback_id is distinct from p_playback or v.duration_seconds is distinct from p_duration or v.captions_ready is distinct from p_captions;
 if not changed then return v.state; end if;
 update academy_private.video_uploads set state=p_state,asset_id=coalesce(p_asset,asset_id),playback_id=p_playback,
 duration_seconds=p_duration,captions_ready=p_captions,updated_at=now() where id=p_job;
 if p_state='ready' and not p_test then
  insert into academy_private.lesson_media(lesson_id,provider,provider_asset_id,provider_playback_id,state,rights_approved,captions_ready,playback_policy,verified_at)
  values(v.lesson_id,'mux',p_asset,p_playback,'ready',false,p_captions,'signed',now())
  on conflict(lesson_id) do update set provider_playback_id=excluded.provider_playback_id,state='ready',
    rights_approved=false,captions_ready=excluded.captions_ready,playback_policy='signed',verified_at=now()
  where academy_private.lesson_media.provider='mux' and academy_private.lesson_media.provider_asset_id=p_asset;
  if not found then raise exception 'Existing asset mismatch' using errcode='22023'; end if;
  update public.academy_lessons set duration_seconds=p_duration where id=v.lesson_id;
 elsif not p_test then
  update academy_private.lesson_media set state='failed',rights_approved=false,captions_ready=false,verified_at=null where lesson_id=v.lesson_id;
 end if;
 return p_state;
end $$;

create function public.academy_owner_approve_video(p_course uuid,p_lesson uuid,p_rights boolean,p_captions_reviewed boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not academy_private.is_release_approver() or p_rights is distinct from true or p_captions_reviewed is distinct from true
 then raise exception 'Owner review required' using errcode='42501'; end if;
 perform academy_private.lock_ingest_lesson(p_course,p_lesson,true);
 update academy_private.lesson_media m set rights_approved=true
 from academy_private.video_uploads j where j.lesson_id=m.lesson_id and m.lesson_id=p_lesson
 and not j.test_asset and j.state='ready' and j.captions_ready and m.captions_ready and m.state='ready'
 and m.verified_at is not null and m.playback_policy='signed' and j.asset_id=m.provider_asset_id and j.playback_id=m.provider_playback_id;
 if not found then raise exception 'Verified signed media with captions required' using errcode='22023'; end if;
 insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.video.owner_reviewed',p_lesson);
 return true;
end $$;

-- No resource bytes are exposed. New signed upload authorizations require an
-- exact reserved object key and an active draft; the optional Storage policy
-- applies the same constraint independently.
create function public.academy_staff_reserve_resource_upload(p_course uuid,p_lesson uuid,p_resource uuid)
returns text language plpgsql security definer set search_path='' as $$
declare target text;
begin
 if not academy_private.is_admin() or not exists(select 1 from academy_private.media_ingest_control where singleton and resource_enabled)
 then raise exception 'Resource ingest disabled' using errcode='42501'; end if;
 perform academy_private.lock_ingest_lesson(p_course,p_lesson,false);
 select object_key into target from academy_private.resources where id=p_resource and lesson_id=p_lesson and verified_at is null and not rights_approved for update;
 if not found or not academy_private.valid_resource_key(p_course,p_lesson,p_resource,target) then raise exception 'Attachment unavailable' using errcode='42501'; end if;
 insert into academy_private.resource_uploads(resource_id,started_by,grant_until) values(p_resource,auth.uid(),now()+interval '2 hours')
 on conflict(resource_id) do update set started_by=auth.uid(),grant_until=now()+interval '2 hours'
 where academy_private.resource_uploads.grant_until<=now() or academy_private.resource_uploads.started_by=auth.uid();
 if not found then raise exception 'Another upload is active' using errcode='42501'; end if;
 return target;
end $$;
create function academy_private.can_insert_resource_object(p_key text)
returns boolean language sql stable security definer set search_path='' as $$
 select academy_private.is_admin() and exists(select 1 from academy_private.media_ingest_control where singleton and resource_enabled)
 and exists(select 1 from academy_private.resource_uploads u join academy_private.resources r on r.id=u.resource_id
 join public.academy_lessons l on l.id=r.lesson_id join public.academy_courses c on c.id=l.course_id
 join public.academy_modules m on m.id=l.module_id and m.course_id=l.course_id
 where r.object_key=p_key and academy_private.valid_resource_key(c.id,l.id,r.id,p_key)
 and u.started_by=auth.uid() and u.grant_until>now() and r.verified_at is null and not r.rights_approved
 and c.status='draft' and not l.is_published and not m.is_published)
$$;
create or replace function academy_private.video_deliverable(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from academy_private.lesson_media m
 where m.lesson_id=p_lesson_id and m.provider='mux' and m.state='ready'
 and m.playback_policy='signed' and m.rights_approved and m.captions_ready
 and m.verified_at is not null and m.verified_at<=now() and m.provider_playback_id ~ '^[A-Za-z0-9_-]{8,128}$'
 and length(btrim(m.provider_asset_id))>0
 and not exists(select 1 from academy_private.video_uploads j join public.academy_lessons l on l.id=j.lesson_id
 where j.lesson_id=m.lesson_id and (j.test_asset or j.state<>'ready' or j.asset_id is distinct from m.provider_asset_id
 or j.playback_id is distinct from m.provider_playback_id or j.duration_seconds is distinct from l.duration_seconds or not j.captions_ready)))
$$;
create function public.academy_staff_ingest_status(p_course uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not academy_private.is_admin() or not exists(select 1 from public.academy_courses where id=p_course and status='draft')
 then raise exception 'Draft unavailable' using errcode='42501'; end if;
 return jsonb_build_object(
 'videos',coalesce((select jsonb_agg(jsonb_build_object('lesson',l.id,'state',j.state,'captions',j.captions_ready,'test',j.test_asset))
 from academy_private.video_uploads j join public.academy_lessons l on l.id=j.lesson_id where l.course_id=p_course),'[]'::jsonb),
 'resources',coalesce((select jsonb_agg(jsonb_build_object('resource',r.id,'verified',r.verified_at is not null))
 from academy_private.resources r join public.academy_lessons l on l.id=r.lesson_id where l.course_id=p_course),'[]'::jsonb));
end $$;
revoke all on function public.academy_staff_ingest_status(uuid) from public,anon,authenticated;
grant execute on function public.academy_staff_ingest_status(uuid) to authenticated;
revoke all on function academy_private.lock_ingest_lesson(uuid,uuid,boolean),academy_private.require_media_capability(text),academy_private.can_insert_resource_object(text) from public,anon,authenticated;
grant execute on function academy_private.can_insert_resource_object(text) to anon,authenticated;
revoke all on function public.academy_staff_reserve_video_upload(uuid,uuid,boolean,text),public.academy_staff_video_upload_status(uuid,uuid),public.academy_owner_approve_video(uuid,uuid,boolean,boolean),
 public.academy_staff_reserve_resource_upload(uuid,uuid,uuid),public.academy_media_lookup(text,uuid,text,text),public.academy_media_bind_upload(text,uuid,text),public.academy_media_record_snapshot(text,uuid,text,boolean,text,text,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.academy_staff_reserve_video_upload(uuid,uuid,boolean,text),public.academy_staff_video_upload_status(uuid,uuid),public.academy_owner_approve_video(uuid,uuid,boolean,boolean),public.academy_staff_reserve_resource_upload(uuid,uuid,uuid) to authenticated;
grant execute on function public.academy_media_lookup(text,uuid,text,text),public.academy_media_bind_upload(text,uuid,text),public.academy_media_record_snapshot(text,uuid,text,boolean,text,text,text,integer,boolean) to anon,authenticated;
commit;
