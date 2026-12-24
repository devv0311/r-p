-- Draft-only, atomic curriculum ordering. No publish or destructive action.
begin;
create function public.academy_staff_move_module(p_course_id uuid,p_module_id uuid,p_direction text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_pos integer; neighbor_id uuid; neighbor_pos integer; neighbor_published boolean; temp_pos bigint;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_direction is null or p_direction not in ('up','down') then
    raise exception 'Invalid direction' using errcode='22023';
  end if;
  -- Same lock as the draft authoring RPCs. Serializes edits in the course.
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  select position into current_pos from public.academy_modules
    where id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft module unavailable' using errcode='42501'; end if;
  select id,position,is_published into neighbor_id,neighbor_pos,neighbor_published
    from public.academy_modules
    where course_id=p_course_id and
      ((p_direction='up' and position<current_pos) or (p_direction='down' and position>current_pos))
    order by case when p_direction='up' then position end desc,position asc limit 1 for update;
  if not found then return false; end if;
  if neighbor_published then raise exception 'Cannot move published module' using errcode='42501'; end if;
  select max(position)::bigint+1 into temp_pos from public.academy_modules where course_id=p_course_id;
  if temp_pos>2147483647 then raise exception 'Invalid curriculum ordering'; end if;
  update public.academy_modules set position=temp_pos::int where id=p_module_id;
  update public.academy_modules set position=current_pos where id=neighbor_id;
  update public.academy_modules set position=neighbor_pos where id=p_module_id;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.module.draft_moved',p_module_id);
  return true;
end $$;

create function public.academy_staff_move_text_lesson(p_course_id uuid,p_module_id uuid,p_lesson_id uuid,p_direction text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_pos integer; neighbor_id uuid; neighbor_pos integer; neighbor_published boolean; neighbor_kind text; temp_pos bigint;
begin
  if auth.uid() is null or not academy_private.is_admin() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_direction is null or p_direction not in ('up','down') then
    raise exception 'Invalid direction' using errcode='22023';
  end if;
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  perform 1 from public.academy_modules where id=p_module_id and course_id=p_course_id and not is_published for update;
  if not found then raise exception 'Draft module unavailable' using errcode='42501'; end if;
  select position into current_pos from public.academy_lessons
    where id=p_lesson_id and module_id=p_module_id and course_id=p_course_id and kind='text' and not is_published for update;
  if not found then raise exception 'Draft text lesson unavailable' using errcode='42501'; end if;
  select id,position,is_published,kind into neighbor_id,neighbor_pos,neighbor_published,neighbor_kind
    from public.academy_lessons where module_id=p_module_id and course_id=p_course_id and
      ((p_direction='up' and position<current_pos) or (p_direction='down' and position>current_pos))
    order by case when p_direction='up' then position end desc,position asc limit 1 for update;
  if not found then return false; end if;
  if neighbor_published or neighbor_kind<>'text' then raise exception 'Adjacent lesson cannot be reordered here' using errcode='42501'; end if;
  select max(position)::bigint+1 into temp_pos from public.academy_lessons where module_id=p_module_id;
  if temp_pos>2147483647 then raise exception 'Invalid curriculum ordering'; end if;
  update public.academy_lessons set position=temp_pos::int where id=p_lesson_id;
  update public.academy_lessons set position=current_pos where id=neighbor_id;
  update public.academy_lessons set position=neighbor_pos where id=p_lesson_id;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.lesson.draft_moved',p_lesson_id);
  return true;
end $$;

revoke all on function public.academy_staff_move_module(uuid,uuid,text),
 public.academy_staff_move_text_lesson(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.academy_staff_move_module(uuid,uuid,text),
 public.academy_staff_move_text_lesson(uuid,uuid,uuid,text) to authenticated;
commit;
