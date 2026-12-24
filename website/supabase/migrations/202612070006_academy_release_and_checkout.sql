-- Local implementation only. Neither release nor checkout is enabled by migration.
-- No owner identities, approved reviews, merchant provider or actual prices seeded.
begin;
create table academy_private.release_approvers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table academy_private.release_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into academy_private.release_control(singleton,enabled) values(true,false);
create table academy_private.publication_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.academy_courses(id),
  requested_by uuid not null references auth.users(id),
  fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
  state text not null default 'requested' check(state in ('requested','approved','stale','published')),
  requested_at timestamptz not null default now(),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  review_reference text check(char_length(review_reference) between 1 and 240),
  published_at timestamptz,
  check(state not in ('approved','published') or (approved_by is not null and approved_at is not null and review_reference is not null)),
  check(state<>'published' or published_at is not null)
);
create unique index academy_one_review_open on academy_private.publication_reviews(course_id)
 where state in ('requested','approved');
create table academy_private.checkout_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  provider text check(provider ~ '^[a-z0-9_-]{1,40}$'),
  check(not enabled or provider is not null)
);
insert into academy_private.checkout_control(singleton,enabled) values(true,false);
revoke all on academy_private.release_approvers,academy_private.release_control,academy_private.publication_reviews,academy_private.checkout_control from public,anon,authenticated;
grant all on academy_private.release_approvers,academy_private.release_control,academy_private.publication_reviews,academy_private.checkout_control to service_role;
alter table academy_private.release_approvers enable row level security;
alter table academy_private.release_control enable row level security;
alter table academy_private.publication_reviews enable row level security;
alter table academy_private.checkout_control enable row level security;

create function academy_private.is_release_approver()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from academy_private.release_approvers where user_id=auth.uid())
$$;
-- Course tree lock: all existing content rows and their parent rows. Staff
-- authoring already locks the course. Row locks also serialize trusted updates
-- and parent FK inserts before hashing the reviewed content.
create function academy_private.lock_draft_tree(p_course_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.academy_courses where id=p_course_id and status='draft' for update;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  perform 1 from public.academy_modules where course_id=p_course_id order by id for update;
  perform 1 from public.academy_lessons where course_id=p_course_id order by id for update;
  perform 1 from public.academy_lesson_content where course_id=p_course_id order by lesson_id for update;
  perform 1 from academy_private.lesson_media m join public.academy_lessons l on l.id=m.lesson_id
    where l.course_id=p_course_id order by m.lesson_id for update of m;
  perform 1 from academy_private.resources r join public.academy_lessons l on l.id=r.lesson_id
    where l.course_id=p_course_id order by r.id for update of r;
  perform 1 from public.academy_prices where course_id=p_course_id order by id for update;
end $$;
-- Canonical ordered JSONB snapshot includes content, media rights and commercial
-- terms. SHA-256 invalidates old review on any edited value; no raw content in review log.
create function academy_private.draft_fingerprint(p_course_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_object(
  'course',to_jsonb(c),
  'modules',coalesce((select jsonb_agg(to_jsonb(m) order by m.position,m.id) from public.academy_modules m where m.course_id=c.id),'[]'::jsonb),
  'lessons',coalesce((select jsonb_agg(to_jsonb(l) order by l.module_id,l.position,l.id) from public.academy_lessons l where l.course_id=c.id),'[]'::jsonb),
  'content',coalesce((select jsonb_agg(to_jsonb(t) order by t.lesson_id) from public.academy_lesson_content t where t.course_id=c.id),'[]'::jsonb),
  'media',coalesce((select jsonb_agg(to_jsonb(m) order by m.lesson_id) from academy_private.lesson_media m join public.academy_lessons l on l.id=m.lesson_id where l.course_id=c.id),'[]'::jsonb),
  'resources',coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from academy_private.resources r join public.academy_lessons l on l.id=r.lesson_id where l.course_id=c.id),'[]'::jsonb),
  'prices',coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from public.academy_prices p where p.course_id=c.id),'[]'::jsonb)
 )::text,'UTF8')),'hex') from public.academy_courses c where c.id=p_course_id and c.status='draft'
$$;
create function academy_private.release_ready(p_course_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare r jsonb;
begin
  r:=academy_private.draft_readiness(p_course_id);
  return (r->>'overview_ready')::boolean and (r->>'module_count')::int>0 and (r->>'lesson_count')::int>0
    and (r->>'active_prices')::int>0 and (r->>'empty_modules')::int=0
    and (r->>'incomplete_text')::int=0 and (r->>'incomplete_video')::int=0
    and (r->>'incomplete_resource')::int=0 and (r->>'unapproved_resources')::int=0
    and (r->>'missing_durations')::int=0
    and not exists(select 1 from public.academy_modules where course_id=p_course_id and is_published)
    and not exists(select 1 from public.academy_lessons where course_id=p_course_id and is_published);
end $$;

create function public.academy_staff_request_release_review(p_course_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_fingerprint text; v_review uuid;
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  perform academy_private.lock_draft_tree(p_course_id);
  if not academy_private.release_ready(p_course_id) then raise exception 'Draft readiness incomplete' using errcode='22023'; end if;
  v_fingerprint:=academy_private.draft_fingerprint(p_course_id);
  select r.id into v_review from academy_private.publication_reviews r
    where r.course_id=p_course_id and r.state in ('requested','approved') and r.fingerprint=v_fingerprint;
  if found then return v_review; end if;
  update academy_private.publication_reviews r set state='stale' where r.course_id=p_course_id and r.state in ('requested','approved');
  insert into academy_private.publication_reviews(course_id,requested_by,fingerprint)
    values(p_course_id,auth.uid(),v_fingerprint) returning id into v_review;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.release.review_requested',v_review);
  return v_review;
end $$;
create function public.academy_staff_release_review_status(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or not academy_private.is_admin() then raise exception 'Staff access required' using errcode='42501'; end if;
  if not exists(select 1 from public.academy_courses where id=p_course_id and status='draft') then raise exception 'Draft unavailable' using errcode='42501'; end if;
  select jsonb_build_object('id',r.id,'state',case when r.fingerprint=academy_private.draft_fingerprint(p_course_id) then r.state else 'stale' end,
    'requested_at',r.requested_at,'approved_at',r.approved_at)
  into result from academy_private.publication_reviews r where r.course_id=p_course_id order by (r.state in ('requested','approved')) desc,r.requested_at desc,r.id desc limit 1;
  return result;
end $$;

-- Approvals are an independently provisioned owner role; ordinary staff never
-- receive this power. The reference records a human-reviewed evidence/version
-- identifier, not arbitrary policy approval from the learner application.
create function public.academy_owner_approve_release(p_review_id uuid,p_content_reviewed boolean,p_rights_reviewed boolean,p_seller_terms_reviewed boolean,p_review_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare review academy_private.publication_reviews%rowtype; v_course uuid;
begin
  perform 1 from academy_private.release_approvers where user_id=auth.uid() for share;
  if not found then raise exception 'Owner release review required' using errcode='42501'; end if;
  if p_content_reviewed is distinct from true or p_rights_reviewed is distinct from true or p_seller_terms_reviewed is distinct from true
    or p_review_reference is null or length(btrim(p_review_reference)) not between 1 and 240 then raise exception 'Review attestations required' using errcode='22023'; end if;
  select course_id into v_course from academy_private.publication_reviews where id=p_review_id;
  if not found then raise exception 'Review unavailable' using errcode='42501'; end if;
  perform academy_private.lock_draft_tree(v_course);
  select * into review from academy_private.publication_reviews where id=p_review_id for update;
  if review.state<>'requested' or review.fingerprint is distinct from academy_private.draft_fingerprint(v_course)
    or not academy_private.release_ready(v_course) then raise exception 'Stale or incomplete review' using errcode='42501'; end if;
  update academy_private.publication_reviews set state='approved',approved_by=auth.uid(),approved_at=now(),review_reference=btrim(p_review_reference) where id=p_review_id;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.release.owner_approved',p_review_id);
end $$;

-- No app release button. Operator must explicitly enable the private release
-- gate after real owner approval and deployment review. Never auto-enable it.
create function public.academy_owner_publish_reviewed_course(p_review_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare review academy_private.publication_reviews%rowtype; v_course uuid;
begin
  perform 1 from academy_private.release_approvers where user_id=auth.uid() for share;
  if not found then raise exception 'Owner release required' using errcode='42501'; end if;
  perform 1 from academy_private.release_control where singleton and enabled for share;
  if not found then raise exception 'Publication disabled' using errcode='42501'; end if;
  select course_id into v_course from academy_private.publication_reviews where id=p_review_id;
  if not found then raise exception 'Review unavailable' using errcode='42501'; end if;
  perform academy_private.lock_draft_tree(v_course);
  select * into review from academy_private.publication_reviews where id=p_review_id for update;
  if review.state<>'approved' or not exists(select 1 from academy_private.release_approvers where user_id=review.approved_by)
    or review.fingerprint is distinct from academy_private.draft_fingerprint(v_course)
    or not academy_private.release_ready(v_course) then raise exception 'Stale or incomplete review' using errcode='42501'; end if;
  update public.academy_modules set is_published=true where course_id=v_course;
  update public.academy_lessons set is_published=true where course_id=v_course;
  update public.academy_courses set status='published',published_at=now() where id=v_course and status='draft';
  update academy_private.publication_reviews set state='published',published_at=now() where id=p_review_id;
  insert into academy_private.audit_log(actor_id,action,subject_id) values(auth.uid(),'academy.release.published',v_course);
  return v_course;
end $$;
revoke all on function academy_private.is_release_approver(),academy_private.lock_draft_tree(uuid),
 academy_private.draft_fingerprint(uuid),academy_private.release_ready(uuid) from public,anon,authenticated;
revoke all on function public.academy_staff_request_release_review(uuid),public.academy_staff_release_review_status(uuid),
 public.academy_owner_approve_release(uuid,boolean,boolean,boolean,text),public.academy_owner_publish_reviewed_course(uuid) from public,anon,authenticated;
grant execute on function public.academy_staff_request_release_review(uuid),public.academy_staff_release_review_status(uuid),
 public.academy_owner_approve_release(uuid,boolean,boolean,boolean,text),public.academy_owner_publish_reviewed_course(uuid) to authenticated;

-- Checkout foundation: no financial vendor or hosted payment link configured.
-- A buyer's price can only be read from the active canonical database record.
create function public.academy_checkout_quote(p_course_id uuid,p_price_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from academy_private.checkout_control where singleton and enabled) then
    raise exception 'Checkout unavailable' using errcode='42501';
  end if;
  if academy_private.has_access(p_course_id) then raise exception 'Course access already exists' using errcode='42501'; end if;
  select jsonb_build_object('course_id',c.id,'price_id',p.id,'title',c.title,'currency',p.currency,'amount_minor',p.amount_minor,'access_days',p.access_days)
  into result from public.academy_courses c join public.academy_prices p on p.course_id=c.id
  where c.id=p_course_id and c.status='published' and c.published_at<=now() and p.id=p_price_id and p.active;
  if not found then raise exception 'Checkout price unavailable' using errcode='42501'; end if;
  return result;
end $$;

-- Future authorized server adapter only. Provider creates an idempotent hosted
-- checkout, then the ledger compares its expected price/currency/term against
-- the canonical locked price, stores immutable amounts, and returns an order ID.
-- The caller must independently determine actual tax and cancel an orphaned
-- checkout if the snapshot no longer matches. This never fulfils an entitlement.
create function public.academy_create_pending_checkout(
 p_user_id uuid,p_course_id uuid,p_price_id uuid,p_provider text,p_checkout_id text,
 p_expected_amount_minor bigint,p_currency text,p_access_days integer,p_tax_minor bigint
) returns uuid language plpgsql security definer set search_path='' as $$
declare c public.academy_courses%rowtype; p public.academy_prices%rowtype;
 v_order public.academy_orders%rowtype; v_item public.academy_order_items%rowtype; v_id uuid;
begin
  if p_user_id is null or p_course_id is null or p_price_id is null or p_provider is null or p_provider !~ '^[a-z0-9_-]{1,40}$'
    or p_checkout_id is null or length(p_checkout_id) not between 1 and 200 or p_expected_amount_minor is null
    or p_expected_amount_minor not between 1 and 1000000000 or p_currency is null or p_currency !~ '^[A-Z]{3}$'
    or p_tax_minor is null or p_tax_minor not between 0 and 1000000000 then raise exception 'Invalid checkout snapshot' using errcode='22023'; end if;
  -- Serialize duplicate checkout IDs, including concurrent retries across courses.
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_checkout_id,0));
  select * into v_order from public.academy_orders where provider=p_provider and provider_checkout_id=p_checkout_id for update;
  if found then
    select * into v_item from public.academy_order_items where order_id=v_order.id and course_id=p_course_id;
    if not found or (select count(*) from public.academy_order_items where order_id=v_order.id)<>1 or
      v_order.user_id is distinct from p_user_id or v_order.currency is distinct from p_currency
      or v_order.subtotal_minor is distinct from p_expected_amount_minor or v_order.tax_minor is distinct from p_tax_minor
      or v_item.price_id is distinct from p_price_id or v_item.amount_minor is distinct from p_expected_amount_minor
      or v_item.access_days is distinct from p_access_days then raise exception 'Checkout replay mismatch' using errcode='22023'; end if;
    return v_order.id;
  end if;
  perform 1 from academy_private.checkout_control where singleton and enabled and provider=p_provider for share;
  if not found then raise exception 'Checkout disabled' using errcode='42501'; end if;
  select * into c from public.academy_courses where id=p_course_id and status='published' and published_at<=now() for update;
  if not found then raise exception 'Course unavailable' using errcode='42501'; end if;
  select * into p from public.academy_prices where id=p_price_id and course_id=p_course_id and active for update;
  if not found or p.amount_minor<>p_expected_amount_minor or p.currency<>p_currency or p.access_days is distinct from p_access_days then
    raise exception 'Checkout price changed' using errcode='22023';
  end if;
  if not exists(select 1 from auth.users where id=p_user_id) or exists(
    select 1 from public.academy_entitlements e join public.academy_order_items i on i.id=e.order_item_id and i.course_id=e.course_id
    join public.academy_orders o on o.id=i.order_id where e.user_id=p_user_id and o.user_id=p_user_id and e.course_id=p_course_id
      and o.state='paid' and e.granted_at<=now() and e.revoked_at is null and (e.expires_at is null or e.expires_at>now()))
  then raise exception 'Buyer unavailable or already enrolled' using errcode='42501'; end if;
  if exists(select 1 from public.academy_orders o join public.academy_order_items i on i.order_id=o.id
    where o.user_id=p_user_id and i.course_id=p_course_id and o.state='pending') then
    raise exception 'Existing pending checkout requires reconciliation' using errcode='42501';
  end if;
  insert into public.academy_orders(user_id,state,provider,provider_checkout_id,currency,subtotal_minor,tax_minor,total_minor)
    values(p_user_id,'pending',p_provider,p_checkout_id,p.currency,p.amount_minor,p_tax_minor,p.amount_minor+p_tax_minor)
    returning id into v_id;
  insert into public.academy_order_items(order_id,course_id,price_id,title_snapshot,amount_minor,access_days)
    values(v_id,c.id,p.id,c.title,p.amount_minor,p.access_days);
  return v_id;
end $$;
revoke all on function public.academy_checkout_quote(uuid,uuid) from public,anon,authenticated;
grant execute on function public.academy_checkout_quote(uuid,uuid) to authenticated;
revoke all on function public.academy_create_pending_checkout(uuid,uuid,uuid,text,text,bigint,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.academy_create_pending_checkout(uuid,uuid,uuid,text,text,bigint,text,integer,bigint) to service_role;
commit;
