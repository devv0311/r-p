-- Explicit operator step ONLY after the Storage service is enabled in an authorized
-- isolated project. Not part of standard DB-only migrations. No objects uploaded.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('academy-resources','academy-resources',false,26214400,
 array['application/pdf','application/zip','text/plain','text/csv','image/png','image/jpeg','image/webp',
 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict(id) do nothing;
do $$ begin
  if not exists(select 1 from storage.buckets where id='academy-resources' and not public) then raise exception 'Academy resources bucket must be private'; end if;
end $$;
-- Restrictive policies protect the dedicated bucket even if unrelated permissive
-- policies exist. Other buckets are not changed by these guards.
create policy academy_resource_read_guard on storage.objects as restrictive for select to public
  using (bucket_id<>'academy-resources' or academy_private.can_read_resource_object(name));
create policy academy_resource_learner_read on storage.objects for select to authenticated
  using (bucket_id='academy-resources' and academy_private.can_read_resource_object(name));
create policy academy_resource_insert_guard on storage.objects as restrictive for insert to public
  with check (bucket_id<>'academy-resources');
create policy academy_resource_update_guard on storage.objects as restrictive for update to public
  using (bucket_id<>'academy-resources') with check (bucket_id<>'academy-resources');
create policy academy_resource_delete_guard on storage.objects as restrictive for delete to public
  using (bucket_id<>'academy-resources');
commit;
