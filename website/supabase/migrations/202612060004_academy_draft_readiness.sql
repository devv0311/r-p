-- Review-only readiness inspection for an authorized staff member.
-- No publication procedure, rights approval, price mutation or permission to publish.
begin;
create function public.academy_staff_draft_readiness(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  course_row public.academy_courses%rowtype;
  module_count integer; lesson_count integer; empty_modules integer;
  incomplete_text integer; incomplete_video integer; incomplete_resource integer;
  unapproved_resources integer; missing_durations integer; active_prices integer;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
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
    where l.course_id=p_course_id and l.kind='video' and not exists (
      select 1 from academy_private.lesson_media m where m.lesson_id=l.id
        and m.state='ready' and m.rights_approved and m.captions_ready
        and length(btrim(m.provider_asset_id))>0 and length(btrim(m.provider_playback_id))>0);
  select count(*) into incomplete_resource from public.academy_lessons l
    where l.course_id=p_course_id and l.kind='resource' and not exists (
      select 1 from academy_private.resources r where r.lesson_id=l.id and r.rights_approved
        and length(btrim(r.object_key))>0);
  select count(*) into unapproved_resources from academy_private.resources r
    join public.academy_lessons l on l.id=r.lesson_id
    where l.course_id=p_course_id and (not r.rights_approved or length(btrim(r.object_key))=0);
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
revoke all on function public.academy_staff_draft_readiness(uuid) from public,anon,authenticated;
grant execute on function public.academy_staff_draft_readiness(uuid) to authenticated;
commit;
