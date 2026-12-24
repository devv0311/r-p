-- Initial academy foundation. Apply only to an authorized isolated Supabase project.
-- No live data, administrator, prices, or payment provider is seeded here.
begin;
create schema academy_private;
revoke all on schema academy_private from public;
grant usage on schema academy_private to anon, authenticated, service_role;

create table public.academy_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  created_at timestamptz not null default now()
);
-- Administrative roles are provisioned by a trusted operator, not user metadata.
create table academy_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.academy_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title text not null check (char_length(trim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 500),
  description text not null default '' check (char_length(description) <= 12000),
  level text check (level in ('beginner','intermediate','advanced','all_levels')),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);
create table public.academy_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.academy_courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  position integer not null check (position >= 0),
  is_published boolean not null default false,
  unique (course_id, position), unique (id, course_id)
);
create table public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.academy_courses(id) on delete cascade,
  module_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  position integer not null check (position >= 0),
  duration_seconds integer check (duration_seconds between 1 and 86400),
  kind text not null default 'video' check (kind in ('video','text','resource')),
  is_published boolean not null default false,
  is_preview boolean not null default false,
  foreign key (module_id, course_id) references public.academy_modules(id, course_id) on delete cascade,
  unique (module_id,position), unique (id,course_id)
);
-- Protected body/caption metadata is separate from publicly readable lesson titles.
create table public.academy_lesson_content (
  lesson_id uuid primary key,
  course_id uuid not null,
  body_text text not null default '',
  transcript_text text,
  foreign key (lesson_id,course_id) references public.academy_lessons(id,course_id) on delete cascade,
  check (char_length(body_text) <= 100000 and (transcript_text is null or char_length(transcript_text) <= 200000))
);
-- Private provider pointers never appear in public catalog or public asset folders.
create table academy_private.lesson_media (
  lesson_id uuid primary key references public.academy_lessons(id) on delete cascade,
  provider text not null check (char_length(provider) between 1 and 40),
  provider_asset_id text not null,
  provider_playback_id text,
  state text not null default 'pending' check (state in ('pending','processing','ready','failed')),
  rights_approved boolean not null default false,
  captions_ready boolean not null default false,
  unique (provider, provider_asset_id)
);
create table academy_private.resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.academy_lessons(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  object_key text not null unique,
  rights_approved boolean not null default false
);
create table public.academy_prices (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.academy_courses(id),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 1000000000),
  access_days integer check (access_days > 0 and access_days <= 36500),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique(id,course_id)
);
create unique index academy_one_active_price_per_currency on public.academy_prices(course_id,currency) where active;

-- Financial ledger: server creates immutable snapshots; no client grants to mutate.
create table public.academy_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  state text not null default 'pending' check (state in ('pending','paid','failed','expired','refunded')),
  provider text not null check (char_length(provider) between 1 and 40),
  provider_checkout_id text not null check (char_length(provider_checkout_id) between 1 and 200),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor > 0 and subtotal_minor <= 1000000000),
  tax_minor bigint not null default 0 check (tax_minor >= 0 and tax_minor <= 1000000000),
  total_minor bigint not null check (total_minor = subtotal_minor + tax_minor),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique(provider,provider_checkout_id),
  check (state not in ('paid','refunded') or paid_at is not null)
);
-- Single quantity per course. Snapshot amount/access term at checkout; no mutable price references used by fulfilment.
create table public.academy_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.academy_orders(id),
  course_id uuid not null references public.academy_courses(id),
  price_id uuid not null,
  title_snapshot text not null check (char_length(title_snapshot) between 1 and 160),
  amount_minor bigint not null check (amount_minor > 0 and amount_minor <= 1000000000),
  access_days integer check (access_days > 0 and access_days <= 36500),
  foreign key (price_id,course_id) references public.academy_prices(id,course_id),
  unique(order_id,course_id), unique(id,course_id)
);
create table academy_private.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.academy_orders(id),
  provider text not null,
  provider_payment_id text not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  unique (provider,provider_payment_id)
);
create table academy_private.payment_events (
  provider text not null,
  event_id text not null,
  order_id uuid not null references public.academy_orders(id),
  provider_payment_id text not null,
  amount_minor bigint not null,
  currency text not null,
  recorded_at timestamptz not null default now(),
  primary key(provider,event_id)
);
-- Refund behavior and access revocation are policy-dependent. No refund action enabled yet.
create table academy_private.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references academy_private.payments(id),
  provider text not null,
  provider_refund_id text not null,
  amount_minor bigint not null check (amount_minor > 0),
  state text not null check (state in ('pending','succeeded','failed')),
  created_at timestamptz not null default now(),
  unique(provider,provider_refund_id)
);
create table public.academy_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  course_id uuid not null references public.academy_courses(id),
  order_item_id uuid not null unique,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  foreign key (order_item_id,course_id) references public.academy_order_items(id,course_id),
  check (expires_at is null or expires_at > granted_at),
  check (revoked_at is null or revoked_at >= granted_at)
);
create table public.academy_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null,
  course_id uuid not null,
  position_seconds integer not null default 0 check (position_seconds between 0 and 86400),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(user_id,lesson_id),
  foreign key (lesson_id,course_id) references public.academy_lessons(id,course_id) on delete cascade
);
create table academy_private.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null check (char_length(action) between 1 and 120),
  subject_id uuid,
  created_at timestamptz not null default now()
);
create index academy_modules_course_idx on public.academy_modules(course_id);
create index academy_lessons_course_idx on public.academy_lessons(course_id);
create index academy_orders_user_idx on public.academy_orders(user_id,created_at desc);
create index academy_entitlement_access_idx on public.academy_entitlements(user_id,course_id) where revoked_at is null;
create index academy_progress_course_idx on public.academy_progress(user_id,course_id);
create index academy_events_order_idx on academy_private.payment_events(order_id);
create index academy_refunds_payment_idx on academy_private.refunds(payment_id);

-- Functions use fixed empty search_path, fully qualified names, and current authenticated user only.
create function academy_private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from academy_private.admins a where a.user_id = (select auth.uid()));
$$;
create function academy_private.has_access(p_course_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.academy_entitlements e where e.course_id=p_course_id and e.user_id=(select auth.uid()) and e.revoked_at is null and (e.expires_at is null or e.expires_at>now()));
$$;
create function academy_private.course_public(p_course_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.academy_courses c where c.id=p_course_id and c.status='published' and c.published_at<=now());
$$;
create function academy_private.lesson_visible(p_lesson_id uuid,p_preview boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id and m.course_id=l.course_id join public.academy_courses c on c.id=l.course_id where l.id=p_lesson_id and m.is_published and l.is_published and (not p_preview or l.is_preview) and ((c.status='published' and c.published_at<=now()) or (not p_preview and academy_private.has_access(c.id))));
$$;
revoke all on all functions in schema academy_private from public;
grant execute on function academy_private.is_admin(),academy_private.has_access(uuid),academy_private.course_public(uuid),academy_private.lesson_visible(uuid,boolean) to anon,authenticated,service_role;

-- Explicit privileges reset potentially permissive Supabase default grants.
revoke all on public.academy_profiles,public.academy_courses,public.academy_modules,public.academy_lessons,public.academy_lesson_content,public.academy_prices,public.academy_orders,public.academy_order_items,public.academy_entitlements,public.academy_progress from public,anon,authenticated;
revoke all on all tables in schema academy_private from public,anon,authenticated;
grant select on public.academy_courses,public.academy_modules,public.academy_lessons,public.academy_lesson_content,public.academy_prices to anon,authenticated;
grant select on public.academy_profiles,public.academy_orders,public.academy_order_items,public.academy_entitlements,public.academy_progress to authenticated;
grant insert (user_id,display_name),update(display_name) on public.academy_profiles to authenticated;
grant insert (user_id,lesson_id,course_id,position_seconds,completed_at),update(position_seconds,completed_at) on public.academy_progress to authenticated;
-- Publication and staff writes remain trusted-server-only until the approval/publish transaction is implemented.
grant all on public.academy_profiles,public.academy_courses,public.academy_modules,public.academy_lessons,public.academy_lesson_content,public.academy_prices,public.academy_orders,public.academy_order_items,public.academy_entitlements,public.academy_progress to service_role;
grant all on all tables in schema academy_private to service_role;

do $$ declare t text; begin
  foreach t in array array['academy_profiles','academy_courses','academy_modules','academy_lessons','academy_lesson_content','academy_prices','academy_orders','academy_order_items','academy_entitlements','academy_progress'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['admins','lesson_media','resources','payments','payment_events','refunds','audit_log'] loop
    execute format('alter table academy_private.%I enable row level security',t);
  end loop;
end $$;
create policy profile_own_read on public.academy_profiles for select to authenticated using (user_id=(select auth.uid()));
create policy profile_own_insert on public.academy_profiles for insert to authenticated with check (user_id=(select auth.uid()));
create policy profile_own_update on public.academy_profiles for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy course_read on public.academy_courses for select to anon,authenticated using (academy_private.course_public(id) or (select academy_private.is_admin()) or academy_private.has_access(id));
create policy module_read on public.academy_modules for select to anon,authenticated using ((is_published and (academy_private.course_public(course_id) or academy_private.has_access(course_id))) or (select academy_private.is_admin()));
create policy lesson_metadata_read on public.academy_lessons for select to anon,authenticated using (academy_private.lesson_visible(id,false) or (select academy_private.is_admin()));
create policy lesson_content_read on public.academy_lesson_content for select to anon,authenticated using (academy_private.lesson_visible(lesson_id,true) or (academy_private.has_access(course_id) and academy_private.lesson_visible(lesson_id,false)) or (select academy_private.is_admin()));
create policy price_read on public.academy_prices for select to anon,authenticated using ((active and academy_private.course_public(course_id)) or (select academy_private.is_admin()));
create policy order_own_read on public.academy_orders for select to authenticated using (user_id=(select auth.uid()));
create policy order_item_own_read on public.academy_order_items for select to authenticated using (exists(select 1 from public.academy_orders o where o.id=order_id and o.user_id=(select auth.uid())));
create policy entitlement_own_read on public.academy_entitlements for select to authenticated using (user_id=(select auth.uid()));
create policy progress_own_read on public.academy_progress for select to authenticated using (user_id=(select auth.uid()));
create policy progress_own_insert on public.academy_progress for insert to authenticated with check (user_id=(select auth.uid()) and academy_private.has_access(course_id) and academy_private.lesson_visible(lesson_id,false));
create policy progress_own_update on public.academy_progress for update to authenticated using (user_id=(select auth.uid()) and academy_private.has_access(course_id) and academy_private.lesson_visible(lesson_id,false)) with check (user_id=(select auth.uid()) and academy_private.has_access(course_id) and academy_private.lesson_visible(lesson_id,false));

-- Trusted RPC only. The caller MUST validate raw webhook signature, provider account,
-- event type/captured status and provider order/payment identity before invoking.
-- Payment provider is not selected; no HTTP webhook or handler is enabled yet.
create function public.academy_fulfill_verified_order(p_order_id uuid,p_provider text,p_checkout_id text,p_event_id text,p_payment_id text,p_amount_minor bigint,p_currency text)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.academy_orders%rowtype; previous academy_private.payment_events%rowtype; payment academy_private.payments%rowtype; item_count bigint; item_total numeric; inserted bigint;
begin
  if p_order_id is null or p_provider is null or p_checkout_id is null or p_event_id is null or p_payment_id is null or p_amount_minor is null or p_currency is null or char_length(p_event_id) not between 1 and 200 or char_length(p_payment_id) not between 1 and 200 then raise exception 'invalid verified event'; end if;
  select * into o from public.academy_orders where id=p_order_id for update;
  if not found or o.provider<>p_provider or o.provider_checkout_id<>p_checkout_id or o.currency<>p_currency or o.total_minor<>p_amount_minor then raise exception 'verified payment does not match order'; end if;
  -- Unique event row is the replay guard even across concurrently locked orders.
  insert into academy_private.payment_events(provider,event_id,order_id,provider_payment_id,amount_minor,currency)
    values (p_provider,p_event_id,p_order_id,p_payment_id,p_amount_minor,p_currency) on conflict (provider,event_id) do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then
    select * into previous from academy_private.payment_events where provider=p_provider and event_id=p_event_id;
    if previous.order_id<>p_order_id or previous.provider_payment_id<>p_payment_id or previous.amount_minor<>p_amount_minor or previous.currency<>p_currency then raise exception 'event replay mismatch'; end if;
    return 'already_processed';
  end if;
  if o.state='paid' then
    select * into payment from academy_private.payments where order_id=o.id;
    if not found or payment.provider<>p_provider or payment.provider_payment_id<>p_payment_id or payment.amount_minor<>p_amount_minor or payment.currency<>p_currency then raise exception 'paid order payment mismatch'; end if;
    return 'already_fulfilled';
  end if;
  if o.state<>'pending' then raise exception 'order not pending; reconciliation required'; end if;
  select count(*),coalesce(sum(amount_minor),0) into item_count,item_total from public.academy_order_items where order_id=o.id;
  if item_count=0 or item_total<>o.subtotal_minor then raise exception 'order snapshot mismatch'; end if;
  insert into academy_private.payments(order_id,provider,provider_payment_id,amount_minor,currency) values(o.id,p_provider,p_payment_id,p_amount_minor,p_currency);
  update public.academy_orders set state='paid',paid_at=now() where id=o.id;
  insert into public.academy_entitlements(user_id,course_id,order_item_id,granted_at,expires_at)
    select o.user_id,i.course_id,i.id,now(),case when i.access_days is null then null else now()+make_interval(days=>i.access_days) end from public.academy_order_items i where i.order_id=o.id;
  return 'fulfilled';
end $$;
revoke all on function public.academy_fulfill_verified_order(uuid,text,text,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.academy_fulfill_verified_order(uuid,text,text,text,text,bigint,text) to service_role;
commit;
