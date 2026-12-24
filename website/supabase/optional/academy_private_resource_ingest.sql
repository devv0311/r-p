-- Apply only after migration 007 and the optional private bucket SQL in an
-- authorized isolated Storage-enabled project. Does not authorize uploads itself.
begin;
drop policy academy_resource_insert_guard on storage.objects;
create policy academy_resource_insert_guard on storage.objects as restrictive for insert to public
 with check(bucket_id<>'academy-resources' or academy_private.can_insert_resource_object(name));
create policy academy_resource_staff_insert on storage.objects for insert to authenticated
 with check(bucket_id='academy-resources' and academy_private.can_insert_resource_object(name));
-- Restrictive update/delete guards remain; no upserts, deletion or learner writes.
create function academy_private.resource_object_matches(p_key text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
 where o.bucket_id='academy-resources' and not b.public and o.name=p_key
 and case when o.metadata->>'size' ~ '^[0-9]{1,9}$' then (o.metadata->>'size')::bigint between 1 and 26214400 else false end
 and o.metadata->>'mimetype'=case substring(p_key from '[.]([a-z0-9]+)$')
 when 'pdf' then 'application/pdf' when 'zip' then 'application/zip' when 'txt' then 'text/plain' when 'csv' then 'text/csv'
 when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg' when 'webp' then 'image/webp'
 when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
 when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation' end)
$$;
create or replace function academy_private.resource_deliverable(p_resource_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from academy_private.resources r join public.academy_lessons l on l.id=r.lesson_id
 where r.id=p_resource_id and r.rights_approved and r.verified_at is not null and r.verified_at<=now()
 and academy_private.valid_resource_key(l.course_id,l.id,r.id,r.object_key)
 and academy_private.resource_object_matches(r.object_key))
$$;
create function public.academy_staff_verify_resource_upload(p_course uuid,p_lesson uuid,p_resource uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare target text;
begin
 if not academy_private.is_admin() or not exists(select 1 from academy_private.media_ingest_control where singleton and resource_enabled)
 then raise exception 'Resource ingest disabled' using errcode='42501'; end if;
 perform academy_private.lock_ingest_lesson(p_course,p_lesson,false);
 select r.object_key into target from academy_private.resources r join academy_private.resource_uploads u on u.resource_id=r.id
 where r.id=p_resource and r.lesson_id=p_lesson for update of r;
 if not found or not academy_private.valid_resource_key(p_course,p_lesson,p_resource,target) or not academy_private.resource_object_matches(target)
 then return false; end if;
 update academy_private.resources set verified_at=coalesce(verified_at,now()) where id=p_resource;
 return true;
end $$;
-- Actual object metadata is not a malware scan or rights proof. The owner
-- attests both independent inspection and rights before release readiness.
create function public.academy_owner_approve_resource(p_course uuid,p_lesson uuid,p_resource uuid,p_rights boolean,p_file_reviewed boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not academy_private.is_release_approver() or p_rights is distinct from true or p_file_reviewed is distinct from true
 then raise exception 'Owner review required' using errcode='42501'; end if;
 perform academy_private.lock_ingest_lesson(p_course,p_lesson,false);
 update academy_private.resources r set rights_approved=true
 where r.id=p_resource and r.lesson_id=p_lesson and r.verified_at is not null
 and academy_private.valid_resource_key(p_course,p_lesson,p_resource,r.object_key) and academy_private.resource_object_matches(r.object_key);
 if not found then raise exception 'Verified object required' using errcode='22023'; end if;
 insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.resource.owner_reviewed',p_resource);
 return true;
end $$;
revoke all on function academy_private.resource_object_matches(text),public.academy_staff_verify_resource_upload(uuid,uuid,uuid),public.academy_owner_approve_resource(uuid,uuid,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.academy_staff_verify_resource_upload(uuid,uuid,uuid),public.academy_owner_approve_resource(uuid,uuid,uuid,boolean,boolean) to authenticated;
commit;
