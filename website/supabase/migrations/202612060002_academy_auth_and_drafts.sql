-- Apply only after 202612060001_academy_foundation.sql; do not run against production yet.
begin;

-- A grant backed by a refunded, mismatched, or unpaid order is not access.
create or replace function academy_private.has_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.academy_entitlements e
    join public.academy_order_items i on i.id = e.order_item_id and i.course_id = e.course_id
    join public.academy_orders o on o.id = i.order_id
    where e.course_id = p_course_id and e.user_id = auth.uid()
      and o.user_id = auth.uid() and o.state = 'paid'
      and e.granted_at <= now() and e.revoked_at is null
      and (e.expires_at is null or e.expires_at > now())
  )
$$;

create function public.academy_is_staff() returns boolean
language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and academy_private.is_admin()
$$;

create function public.academy_has_course_access(p_course_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and academy_private.has_access(p_course_id)
$$;

-- Text progress may only be saved through a narrowly scoped, checked RPC.
-- Future video progress needs its own path; there is no trusted playback yet.
revoke insert, update, delete on public.academy_progress from public, authenticated, anon;
-- Foundation grants specific columns, which table-level REVOKE alone does not remove.
revoke insert (user_id,lesson_id,course_id,position_seconds,completed_at),
  update (position_seconds,completed_at) on public.academy_progress from public,authenticated,anon;
drop policy progress_own_insert on public.academy_progress;
drop policy progress_own_update on public.academy_progress;
create function public.academy_complete_text_lesson(p_course_id uuid, p_lesson_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_duration int;
begin
  if v_user is null or not academy_private.has_access(p_course_id) then
    raise exception 'Course access required' using errcode = '42501';
  end if;
  select coalesce(l.duration_seconds,0) into v_duration
    from public.academy_lessons l
    join public.academy_modules m on m.id = l.module_id and m.course_id = l.course_id
    join public.academy_courses c on c.id = l.course_id
    join public.academy_lesson_content t on t.lesson_id = l.id and t.course_id = l.course_id
    where l.id = p_lesson_id and l.course_id = p_course_id
      and l.kind = 'text' and l.is_published and m.is_published
      and c.status = 'published' and c.published_at <= now()
      and length(btrim(t.body_text)) > 0;
  if not found then raise exception 'Lesson unavailable' using errcode = '42501'; end if;
  insert into public.academy_progress(user_id, lesson_id, course_id, position_seconds, completed_at, updated_at)
    values (v_user, p_lesson_id, p_course_id, v_duration, now(), now())
    on conflict(user_id, lesson_id) do update set
      position_seconds = excluded.position_seconds,
      completed_at = coalesce(public.academy_progress.completed_at, excluded.completed_at),
      updated_at = excluded.updated_at;
end $$;

-- All editing commands require the private, trusted staff membership row.
-- No RPC accepts a publication flag, publication date, role, or price.
create function public.academy_staff_save_draft(
  p_course_id uuid, p_slug text, p_title text, p_summary text, p_description text, p_level text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 100
     or p_title is null or length(btrim(p_title)) = 0 or length(p_title) > 160
     or p_summary is null or length(p_summary) > 500
     or p_description is null or length(p_description) > 12000
     or p_level is null or p_level not in ('beginner','intermediate','advanced','all_levels') then
    raise exception 'Invalid course fields' using errcode = '22023';
  end if;
  if p_course_id is null then
    insert into public.academy_courses(slug,title,summary,description,level,status)
      values(p_slug,btrim(p_title),p_summary,p_description,p_level,'draft') returning id into v_id;
  else
    update public.academy_courses set slug=p_slug,title=btrim(p_title),
      summary=p_summary,description=p_description,level=p_level
      where id=p_course_id and status='draft' returning id into v_id;
    if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  end if;
  insert into academy_private.audit_log(actor_id,action,subject_id)
    values(auth.uid(),'academy.course.draft_saved',v_id);
  return v_id;
end $$;

create function public.academy_staff_save_module(p_course_id uuid, p_module_id uuid, p_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_position integer;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) = 0 or length(p_title) > 160 then
    raise exception 'Invalid module title' using errcode = '22023';
  end if;
  -- Serialize changes to a single course and prevent publication races.
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  if p_module_id is null then
    select coalesce(max(position)+1,0) into v_position from public.academy_modules where course_id=p_course_id;
    insert into public.academy_modules(course_id,title,position,is_published)
      values(p_course_id,btrim(p_title),v_position,false) returning id into v_id;
  else
    update public.academy_modules set title=btrim(p_title)
      where id=p_module_id and course_id=p_course_id and not is_published returning id into v_id;
    if not found then raise exception 'Draft module unavailable' using errcode = '42501'; end if;
  end if;
  insert into academy_private.audit_log(actor_id,action,subject_id)
    values(auth.uid(),'academy.module.draft_saved',v_id);
  return v_id;
end $$;

create function public.academy_staff_save_text_lesson(
  p_course_id uuid, p_module_id uuid, p_lesson_id uuid,
  p_title text, p_duration_seconds integer, p_body_text text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_position integer;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) = 0 or length(p_title) > 160
      or p_duration_seconds is null or p_duration_seconds not between 1 and 86400
      or p_body_text is null or length(p_body_text) > 100000 then
    raise exception 'Invalid lesson fields' using errcode = '22023';
  end if;
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  perform 1 from public.academy_modules where id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft module unavailable' using errcode = '42501'; end if;
  if p_lesson_id is null then
    select coalesce(max(position)+1,0) into v_position from public.academy_lessons where module_id=p_module_id;
    insert into public.academy_lessons(course_id,module_id,title,position,duration_seconds,kind,is_published,is_preview)
      values(p_course_id,p_module_id,btrim(p_title),v_position,p_duration_seconds,'text',false,false)
      returning id into v_id;
  else
    update public.academy_lessons set title=btrim(p_title),duration_seconds=p_duration_seconds
      where id=p_lesson_id and course_id=p_course_id and module_id=p_module_id
        and kind='text' and not is_published returning id into v_id;
    if not found then raise exception 'Draft text lesson unavailable' using errcode = '42501'; end if;
  end if;
  insert into public.academy_lesson_content(lesson_id,course_id,body_text)
    values(v_id,p_course_id,p_body_text)
    on conflict(lesson_id) do update set body_text=excluded.body_text;
  insert into academy_private.audit_log(actor_id,action,subject_id)
    values(auth.uid(),'academy.lesson.draft_saved',v_id);
  return v_id;
end $$;

revoke all on function public.academy_is_staff(), public.academy_has_course_access(uuid),
  public.academy_complete_text_lesson(uuid,uuid),
  public.academy_staff_save_draft(uuid,text,text,text,text,text),
  public.academy_staff_save_module(uuid,uuid,text),
  public.academy_staff_save_text_lesson(uuid,uuid,uuid,text,integer,text) from public, anon;
grant execute on function public.academy_is_staff(), public.academy_has_course_access(uuid),
  public.academy_complete_text_lesson(uuid,uuid),
  public.academy_staff_save_draft(uuid,text,text,text,text,text),
  public.academy_staff_save_module(uuid,uuid,text),
  public.academy_staff_save_text_lesson(uuid,uuid,uuid,text,integer,text) to authenticated;
commit;
