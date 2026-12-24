-- Commerce acceptance is restricted to synthetic local sandbox orders. No
-- financial provider, tax treatment, live checkout or refund control is enabled.
begin;
alter table public.academy_orders drop constraint academy_orders_state_check;
alter table public.academy_orders add constraint academy_orders_state_check
 check(state in ('pending','paid','failed','expired','refunded','disputed','review'));
alter table public.academy_orders add constraint academy_review_capture_required check(state not in ('disputed','review') or paid_at is not null);

create table academy_private.commerce_adapter_control(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 provider text check(provider in ('local-sandbox','stripe-test')),
 refunds_enabled boolean not null default false,
 capability_hash bytea check(octet_length(capability_hash)=32),
 check(not enabled or (provider is not null and capability_hash is not null)),
 check(not refunds_enabled or enabled)
);
insert into academy_private.commerce_adapter_control(singleton) values(true);
create table academy_private.commerce_refund_approvers(
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table academy_private.checkout_attempts(
 order_id uuid primary key references public.academy_orders(id),
 provider text not null check(provider in ('local-sandbox','stripe-test')),
 bound_checkout_id text unique check((provider='local-sandbox' and bound_checkout_id ~ '^sandbox_[a-zA-Z0-9_]{8,120}$') or (provider='stripe-test' and bound_checkout_id ~ '^cs_test_[a-zA-Z0-9]{8,180}$')),
 created_at timestamptz not null default now(),
 bound_at timestamptz,
 check((bound_checkout_id is null)=(bound_at is null))
);
create table academy_private.commerce_event_receipts(
 provider text not null check(provider in ('local-sandbox','stripe-test')),
 event_id text not null check(length(event_id) between 1 and 180),
 event_digest text not null check(event_digest ~ '^[a-f0-9]{64}$'),
 order_id uuid not null references public.academy_orders(id),
 outcome text not null check(outcome in ('processed','mismatch','review')),
 received_at timestamptz not null default now(),
 primary key(provider,event_id)
);
create table academy_private.commerce_reconciliation(
 order_id uuid not null references public.academy_orders(id),
 reason text not null check(reason in ('amount_or_currency_mismatch','late_capture','disputed','payment_identity_mismatch')),
 opened_at timestamptz not null default now(),
 primary key(order_id,reason)
);
create table academy_private.commerce_refund_requests(
 id uuid primary key,
 order_id uuid not null references public.academy_orders(id),
 payment_id uuid not null references academy_private.payments(id),
 requested_by uuid not null references auth.users(id),
 amount_minor bigint not null check(amount_minor>0 and amount_minor<=1000000000),
 provider_refund_id text not null unique,
 state text not null default 'requested' check(state in ('requested','pending','succeeded','failed')),
 created_at timestamptz not null default now()
);
create unique index academy_one_inflight_refund on academy_private.commerce_refund_requests(order_id) where state in ('requested','pending');
create index academy_commerce_attempt_order_idx on academy_private.checkout_attempts(order_id);
alter table academy_private.commerce_adapter_control enable row level security;
alter table academy_private.commerce_refund_approvers enable row level security;
alter table academy_private.checkout_attempts enable row level security;
alter table academy_private.commerce_event_receipts enable row level security;
alter table academy_private.commerce_reconciliation enable row level security;
alter table academy_private.commerce_refund_requests enable row level security;
revoke all on academy_private.commerce_adapter_control,academy_private.commerce_refund_approvers,academy_private.checkout_attempts,academy_private.commerce_event_receipts,academy_private.commerce_reconciliation,academy_private.commerce_refund_requests from public,anon,authenticated;
grant all on academy_private.commerce_adapter_control,academy_private.commerce_refund_approvers,academy_private.checkout_attempts,academy_private.commerce_event_receipts,academy_private.commerce_reconciliation,academy_private.commerce_refund_requests to service_role;

create function academy_private.require_commerce_capability(p_capability text)
returns text language plpgsql security definer set search_path='' as $$
declare v_provider text;
begin
 if p_capability is null or p_capability !~ '^[0-9a-f]{64}$' then raise exception 'Commerce adapter unavailable' using errcode='42501';end if;
 select provider into v_provider from academy_private.commerce_adapter_control where singleton and enabled and capability_hash=sha256(convert_to(p_capability,'UTF8')) for share;
 if not found then raise exception 'Commerce adapter unavailable' using errcode='42501';end if;
 return v_provider;
end $$;
create function academy_private.commerce_order_snapshot(p_order uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('order_id',o.id,'provider',o.provider,'created_at',o.created_at,'checkout_id',a.bound_checkout_id,'state',o.state,'currency',o.currency,'amount_minor',o.total_minor,
 'course_id',i.course_id,'price_id',i.price_id,'access_days',i.access_days,'test',true)
 from public.academy_orders o join academy_private.checkout_attempts a on a.order_id=o.id
 join public.academy_order_items i on i.order_id=o.id
 where o.id=p_order and o.provider=a.provider
$$;
-- Order first, provider second. The durable order ID is the provider
-- idempotency key; retry the same reservation, never create a second purchase.
create function public.academy_sandbox_reserve_checkout(p_course uuid,p_price uuid,p_capability text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.academy_courses%rowtype;p public.academy_prices%rowtype;v_order uuid;v_existing_price uuid;v_user uuid:=auth.uid();v_provider text;
begin
 if v_user is null then raise exception 'Sign-in required' using errcode='42501';end if;
 v_provider:=academy_private.require_commerce_capability(p_capability);
 perform 1 from academy_private.checkout_control where singleton and enabled and provider=v_provider for share;
 if not found then raise exception 'Checkout disabled' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('sandbox-checkout:'||v_user::text||':'||p_course::text,0));
 select * into c from public.academy_courses where id=p_course and status='published' and published_at<=now() and slug like 'synthetic-commerce-%' for share;
 if not found or academy_private.has_access(p_course) then raise exception 'Course unavailable or already owned' using errcode='42501';end if;
 if exists(select 1 from public.academy_orders o join public.academy_order_items i on i.order_id=o.id where o.user_id=v_user and i.course_id=p_course and o.state in ('review','disputed')) then
  raise exception 'Existing capture or dispute requires reconciliation' using errcode='42501';end if;
 select o.id,i.price_id into v_order,v_existing_price from public.academy_orders o join public.academy_order_items i on i.order_id=o.id
 where o.user_id=v_user and i.course_id=p_course and o.state='pending' order by o.created_at limit 1 for update of o;
 if found then
  if v_existing_price<>p_price or not exists(select 1 from academy_private.checkout_attempts where order_id=v_order and provider=v_provider) then
   raise exception 'Existing pending checkout requires reconciliation' using errcode='42501';end if;
  return academy_private.commerce_order_snapshot(v_order);
 end if;
 select * into p from public.academy_prices where id=p_price and course_id=p_course and active and currency in ('INR','AED','USD') for share;
 if not found then raise exception 'Price unavailable' using errcode='42501';end if;
 v_order:=gen_random_uuid();
 -- Zero tax only for this synthetic fixture. Not a seller tax decision.
 insert into public.academy_orders(id,user_id,provider,provider_checkout_id,currency,subtotal_minor,tax_minor,total_minor)
 values(v_order,v_user,v_provider,'reserved-'||v_order::text,p.currency,p.amount_minor,0,p.amount_minor);
 insert into public.academy_order_items(order_id,course_id,price_id,title_snapshot,amount_minor,access_days)
 values(v_order,c.id,p.id,c.title,p.amount_minor,p.access_days);
 insert into academy_private.checkout_attempts(order_id,provider) values(v_order,v_provider);
 return academy_private.commerce_order_snapshot(v_order);
end $$;
create function public.academy_sandbox_bind_checkout(p_capability text,p_order uuid,p_checkout text,p_amount bigint,p_currency text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.academy_orders%rowtype;a academy_private.checkout_attempts%rowtype;v_provider text;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if p_checkout is null or (v_provider='local-sandbox' and p_checkout !~ '^sandbox_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and p_checkout !~ '^cs_test_[a-zA-Z0-9]{8,180}$') then raise exception 'Invalid provider reference';end if;
 select * into o from public.academy_orders where id=p_order and provider=v_provider for update;
 if not found or o.total_minor is distinct from p_amount or o.currency is distinct from p_currency then raise exception 'Provider snapshot mismatch';end if;
 select * into a from academy_private.checkout_attempts where order_id=o.id for update;
 if not found then raise exception 'Reservation unavailable';end if;
 if a.bound_checkout_id is not null then
  if a.bound_checkout_id<>p_checkout then raise exception 'Checkout replay mismatch';end if;
  return academy_private.commerce_order_snapshot(o.id);
 end if;
 if o.state<>'pending' then raise exception 'Reservation unavailable';end if;
 update academy_private.checkout_attempts set bound_checkout_id=p_checkout,bound_at=now() where order_id=o.id;
 update public.academy_orders set provider_checkout_id=p_checkout where id=o.id;
 return academy_private.commerce_order_snapshot(o.id);
end $$;
create function public.academy_sandbox_lookup(p_capability text,p_order uuid,p_checkout text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid;v_provider text;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if num_nonnulls(p_order,p_checkout)<>1 then raise exception 'Invalid lookup';end if;
 select order_id into v_id from academy_private.checkout_attempts where provider=v_provider and ((p_order is not null and order_id=p_order) or (p_checkout is not null and bound_checkout_id=p_checkout));
 return academy_private.commerce_order_snapshot(v_id);
end $$;

-- The adapter calls this only after authoritative provider lookup. Browser
-- success, event payload text, client price or delivery return cannot fulfil.
create function public.academy_sandbox_record_snapshot(
 p_capability text,p_order uuid,p_checkout text,p_event text,p_digest text,
 p_amount bigint,p_currency text,p_state text,p_payment text,p_refunds jsonb
) returns text language plpgsql security definer set search_path='' as $$
declare o public.academy_orders%rowtype; a academy_private.checkout_attempts%rowtype; receipt academy_private.commerce_event_receipts%rowtype;
 payment academy_private.payments%rowtype; refund academy_private.refunds%rowtype; item jsonb;
 v_refund_id text;v_refund_minor bigint;v_refund_state text;v_total bigint:=0;v_items bigint;v_item_total numeric;v_outcome text:='processed';v_provider text;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if p_event is null or length(p_event) not between 1 and 180 or p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
 or p_state is null or p_state not in ('pending','paid','failed','expired','disputed')
 or p_refunds is null or jsonb_typeof(p_refunds)<>'array' or jsonb_array_length(p_refunds)>50 then raise exception 'Invalid verified snapshot';end if;
 perform pg_advisory_xact_lock(hashtextextended(v_provider||':event:'||p_event,0));
 select * into receipt from academy_private.commerce_event_receipts where provider=v_provider and event_id=p_event;
 if found then
  if receipt.order_id is distinct from p_order or receipt.event_digest is distinct from p_digest then raise exception 'Event replay mismatch';end if;
  return 'replayed';
 end if;
 select * into o from public.academy_orders where id=p_order and provider=v_provider for update;
 if not found then raise exception 'Order unavailable';end if;
 select * into a from academy_private.checkout_attempts where order_id=o.id for update;
 if not found or a.bound_checkout_id is null or a.bound_checkout_id is distinct from p_checkout or o.provider_checkout_id is distinct from p_checkout then raise exception 'Provider checkout mismatch';end if;
 if o.total_minor is distinct from p_amount or o.currency is distinct from p_currency then
  insert into academy_private.commerce_reconciliation(order_id,reason) values(o.id,'amount_or_currency_mismatch') on conflict do nothing;
  insert into academy_private.commerce_event_receipts(provider,event_id,event_digest,order_id,outcome) values(v_provider,p_event,p_digest,o.id,'mismatch');
  return 'needs_review';
 end if;
 if p_state in ('pending','failed','expired') then
  if p_payment is not null or jsonb_array_length(p_refunds)<>0 then raise exception 'Unexpected capture/refund on unpaid snapshot';end if;
  if o.state='pending' and p_state in ('failed','expired') then update public.academy_orders set state=p_state where id=o.id;end if;
  insert into academy_private.commerce_event_receipts(provider,event_id,event_digest,order_id,outcome) values(v_provider,p_event,p_digest,o.id,'processed');
  return 'processed';
 end if;
 if p_payment is null or (v_provider='local-sandbox' and p_payment !~ '^sandboxpay_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and p_payment !~ '^pi_[a-zA-Z0-9]{8,180}$') then raise exception 'Invalid payment reference';end if;
 select * into payment from academy_private.payments where order_id=o.id;
 if found and (payment.provider<>v_provider or payment.provider_payment_id<>p_payment or payment.amount_minor<>o.total_minor or payment.currency<>o.currency) or
 exists(select 1 from academy_private.payments where provider=v_provider and provider_payment_id=p_payment and order_id<>o.id) then
  insert into academy_private.commerce_reconciliation(order_id,reason) values(o.id,'payment_identity_mismatch') on conflict do nothing;
  insert into academy_private.commerce_event_receipts(provider,event_id,event_digest,order_id,outcome) values(v_provider,p_event,p_digest,o.id,'mismatch');
  return 'needs_review';
 end if;
 if payment.id is null then
  select count(*),coalesce(sum(amount_minor),0) into v_items,v_item_total from public.academy_order_items where order_id=o.id;
  if v_items<>1 or v_item_total<>o.subtotal_minor then raise exception 'Order snapshot mismatch';end if;
  insert into academy_private.payments(order_id,provider,provider_payment_id,amount_minor,currency) values(o.id,v_provider,p_payment,o.total_minor,o.currency) returning * into payment;
  if o.state='pending' and p_state='paid' then
   update public.academy_orders set state='paid',paid_at=now() where id=o.id;
   insert into public.academy_entitlements(user_id,course_id,order_item_id,granted_at,expires_at)
    select o.user_id,i.course_id,i.id,now(),case when i.access_days is null then null else now()+make_interval(days=>i.access_days) end from public.academy_order_items i where i.order_id=o.id;
  else
   -- A verified capture after terminal failure/expiry is a finance exception,
   -- not automatic access (buyer may already have another paid order).
   update public.academy_orders set state=case when p_state='disputed' then 'disputed' else 'review' end,paid_at=now() where id=o.id;
   insert into academy_private.commerce_reconciliation(order_id,reason) values(o.id,case when p_state='disputed' then 'disputed' else 'late_capture' end) on conflict do nothing;
   v_outcome:='review';
  end if;
 end if;
 -- Refund records are immutable in amount and identity. The whole event and
 -- any tentative capture roll back on over-refund or conflicting identities.
 if exists(select 1 from jsonb_array_elements(p_refunds) r group by r->>'id' having count(*)>1) then raise exception 'Duplicate refund reference';end if;
 for item in select value from jsonb_array_elements(p_refunds) loop
  v_refund_id:=item->>'id';v_refund_state:=item->>'state';
  if jsonb_typeof(item) is distinct from 'object' or v_refund_id is null or ((v_provider='local-sandbox' and v_refund_id !~ '^sandboxrefund_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and v_refund_id !~ '^re_[a-zA-Z0-9]{8,180}$'))
    or v_refund_state is null or v_refund_state not in ('pending','succeeded','failed')
    or jsonb_typeof(item->'amount_minor') is distinct from 'number' or (item->>'amount_minor') !~ '^[1-9][0-9]{0,9}$'
    then raise exception 'Invalid verified refund';end if;
  v_refund_minor:=(item->>'amount_minor')::bigint;
  if v_refund_minor>payment.amount_minor then raise exception 'Refund exceeds capture';end if;
  select * into refund from academy_private.refunds where provider=v_provider and provider_refund_id=v_refund_id for update;
  if found then
   if refund.payment_id<>payment.id or refund.amount_minor<>v_refund_minor then raise exception 'Refund identity mismatch';end if;
   if refund.state='pending' then update academy_private.refunds set state=v_refund_state where id=refund.id;
   elsif refund.state<>v_refund_state and v_refund_state<>'pending' then raise exception 'Conflicting terminal refund';end if;
  else
   insert into academy_private.refunds(payment_id,provider,provider_refund_id,amount_minor,state) values(payment.id,v_provider,v_refund_id,v_refund_minor,v_refund_state);
  end if;
  update academy_private.commerce_refund_requests q set state=r.state from academy_private.refunds r
   where q.payment_id=payment.id and q.provider_refund_id=r.provider_refund_id and r.provider=v_provider
   and q.amount_minor=r.amount_minor and r.provider_refund_id=v_refund_id and q.state in ('requested','pending');
 end loop;
 select coalesce(sum(amount_minor),0) into v_total from academy_private.refunds where payment_id=payment.id and state='succeeded';
 if v_total>payment.amount_minor then raise exception 'Refund total exceeds capture';end if;
 if v_total=payment.amount_minor then
  update public.academy_orders set state='refunded' where id=o.id;
  update public.academy_entitlements e set revoked_at=coalesce(e.revoked_at,now()) where exists(select 1 from public.academy_order_items i where i.id=e.order_item_id and i.order_id=o.id);
 elsif p_state='disputed' then
  update public.academy_orders set state='disputed' where id=o.id and state<>'refunded';
  update public.academy_entitlements e set revoked_at=coalesce(e.revoked_at,now()) where exists(select 1 from public.academy_order_items i where i.id=e.order_item_id and i.order_id=o.id);
  insert into academy_private.commerce_reconciliation(order_id,reason) values(o.id,'disputed') on conflict do nothing;
  v_outcome:='review';
 end if;
 -- Partial refunds are recorded without automatic revocation in this
 -- synthetic policy; actual seller policy remains undecided. No reinstatement.
 insert into academy_private.commerce_event_receipts(provider,event_id,event_digest,order_id,outcome) values(v_provider,p_event,p_digest,o.id,v_outcome);
 return case when v_outcome='review' then 'needs_review' else 'processed' end;
end $$;

-- Owner-only test refund request, no money moved by this RPC. Provider adapter
-- uses the stable request ID as its idempotency key and reconciles verified result.
create function public.academy_sandbox_reserve_refund(p_capability text,p_order uuid,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.academy_orders%rowtype;pay academy_private.payments%rowtype;req academy_private.commerce_refund_requests%rowtype;
 remaining bigint;v_user uuid:=auth.uid();v_provider text;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if v_user is null or p_request is null or not exists(select 1 from academy_private.commerce_refund_approvers where user_id=v_user) or
 not exists(select 1 from academy_private.commerce_adapter_control where singleton and enabled and refunds_enabled)
 then raise exception 'Refund approval unavailable' using errcode='42501';end if;
 select * into o from public.academy_orders where id=p_order and provider=v_provider for update;
 if not found or not exists(select 1 from academy_private.checkout_attempts where order_id=o.id and bound_checkout_id is not null) then raise exception 'Order unavailable';end if;
 select * into req from academy_private.commerce_refund_requests where id=p_request;
 if found then
  if req.order_id<>o.id or req.requested_by<>v_user then raise exception 'Refund replay mismatch';end if;
  return jsonb_build_object('request_id',req.id,'provider',v_provider,'created_at',req.created_at,'payment_id',(select provider_payment_id from academy_private.payments where id=req.payment_id),'checkout_id',o.provider_checkout_id,'refund_id',req.provider_refund_id,'amount_minor',req.amount_minor,'state',req.state);
 end if;
 select * into req from academy_private.commerce_refund_requests where order_id=o.id and state in ('requested','pending');
 if found then
  return jsonb_build_object('request_id',req.id,'provider',v_provider,'created_at',req.created_at,'payment_id',(select provider_payment_id from academy_private.payments where id=req.payment_id),'checkout_id',o.provider_checkout_id,'refund_id',req.provider_refund_id,'amount_minor',req.amount_minor,'state',req.state);
 end if;
 if o.state<>'paid' then raise exception 'Only a paid synthetic order is refundable';end if;
 select * into pay from academy_private.payments where order_id=o.id;
 if not found or pay.amount_minor<>o.total_minor then raise exception 'Capture unavailable';end if;
 if exists(select 1 from academy_private.refunds where payment_id=pay.id and state='pending') then raise exception 'Pending refund requires reconciliation';end if;
 select pay.amount_minor-coalesce(sum(amount_minor),0) into remaining from academy_private.refunds where payment_id=pay.id and state='succeeded';
 if remaining<=0 then raise exception 'No refundable balance';end if;
 insert into academy_private.commerce_refund_requests(id,order_id,payment_id,requested_by,amount_minor,provider_refund_id)
 values(p_request,o.id,pay.id,v_user,remaining,case when v_provider='local-sandbox' then 'sandboxrefund_'||replace(p_request::text,'-','') else 'reservation-'||p_request::text end) returning * into req;
 insert into academy_private.audit_log(actor_id,action,subject_id) values(v_user,'academy.sandbox.refund_requested',p_request);
 return jsonb_build_object('request_id',req.id,'provider',v_provider,'created_at',req.created_at,'payment_id',(select provider_payment_id from academy_private.payments where id=req.payment_id),'checkout_id',o.provider_checkout_id,'refund_id',req.provider_refund_id,'amount_minor',req.amount_minor,'state',req.state);
end $$;

create function public.academy_sandbox_bind_refund(p_capability text,p_order uuid,p_request uuid,p_refund text,p_amount bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_provider text; o public.academy_orders%rowtype; q academy_private.commerce_refund_requests%rowtype;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if v_provider<>'stripe-test' or p_refund is null or p_refund !~ '^re_[a-zA-Z0-9]{8,180}$' then raise exception 'Invalid test refund binding';end if;
 select * into o from public.academy_orders where id=p_order and provider=v_provider for update;
 if not found then raise exception 'Order unavailable';end if;
 select * into q from academy_private.commerce_refund_requests where id=p_request and order_id=o.id for update;
 if not found or q.amount_minor is distinct from p_amount then raise exception 'Refund snapshot mismatch';end if;
 if q.provider_refund_id=p_refund then return true;end if;
 if q.provider_refund_id<>('reservation-'||p_request::text) or q.state not in ('requested','pending') then raise exception 'Refund binding mismatch';end if;
 if exists(select 1 from academy_private.refunds r where r.provider=v_provider and r.provider_refund_id=p_refund and (r.payment_id<>q.payment_id or r.amount_minor<>q.amount_minor)) then raise exception 'Refund identity mismatch';end if;
 update academy_private.commerce_refund_requests set provider_refund_id=p_refund,
 state=coalesce((select r.state from academy_private.refunds r where r.provider=v_provider and r.provider_refund_id=p_refund and r.payment_id=q.payment_id and r.amount_minor=q.amount_minor),state) where id=q.id;
 return true;
end $$;

-- Narrow user-facing payment records. No gateway identifiers, email or cards.
create function public.academy_my_payment_records(p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign-in required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(x.row order by x.created_at desc) from (
 select o.created_at,jsonb_build_object('id',o.id,'state',o.state,'currency',o.currency,'subtotal_minor',o.subtotal_minor,'tax_minor',o.tax_minor,
 'total_minor',o.total_minor,'created_at',o.created_at,'paid_at',o.paid_at,'test',o.provider in ('local-sandbox','stripe-test'),'managed',a.order_id is not null,
 'course_id',i.course_id,'title',i.title_snapshot,'access_days',i.access_days,
 'refunded_minor',coalesce((select sum(r.amount_minor) from academy_private.refunds r join academy_private.payments p on p.id=r.payment_id where p.order_id=o.id and r.state='succeeded'),0)) as row
 from public.academy_orders o join public.academy_order_items i on i.order_id=o.id left join academy_private.checkout_attempts a on a.order_id=o.id
 where o.user_id=auth.uid() and (p_order is null or o.id=p_order) order by o.created_at desc limit 100) x),'[]'::jsonb);
end $$;
create function public.academy_staff_commerce_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not (academy_private.is_admin() or exists(select 1 from academy_private.commerce_refund_approvers where user_id=auth.uid()))
 then raise exception 'Staff required' using errcode='42501';end if;
 return jsonb_build_object('can_refund',exists(select 1 from academy_private.commerce_refund_approvers where user_id=auth.uid()) and exists(select 1 from academy_private.commerce_adapter_control where singleton and enabled and refunds_enabled),
 'orders',coalesce((select jsonb_agg(x.row order by x.created_at desc) from (
 select o.created_at,jsonb_build_object('id',o.id,'state',o.state,'currency',o.currency,'total_minor',o.total_minor,'created_at',o.created_at,
 'title',i.title_snapshot,'bound',a.bound_checkout_id is not null,
 'issues',coalesce((select jsonb_agg(r.reason order by r.reason) from academy_private.commerce_reconciliation r where r.order_id=o.id),'[]'::jsonb),
 'refund_pending',exists(select 1 from academy_private.commerce_refund_requests q where q.order_id=o.id and q.state in ('requested','pending')),
 'refunded_minor',coalesce((select sum(r.amount_minor) from academy_private.refunds r join academy_private.payments p on p.id=r.payment_id where p.order_id=o.id and r.state='succeeded'),0)) row
 from public.academy_orders o join academy_private.checkout_attempts a on a.order_id=o.id join public.academy_order_items i on i.order_id=o.id
 order by o.created_at desc limit 100) x),'[]'::jsonb));
end $$;
revoke all on function academy_private.require_commerce_capability(text),academy_private.commerce_order_snapshot(uuid) from public,anon,authenticated;
revoke all on function public.academy_sandbox_reserve_checkout(uuid,uuid,text),public.academy_sandbox_bind_checkout(text,uuid,text,bigint,text),public.academy_sandbox_lookup(text,uuid,text),
 public.academy_sandbox_record_snapshot(text,uuid,text,text,text,bigint,text,text,text,jsonb),public.academy_sandbox_reserve_refund(text,uuid,uuid),public.academy_sandbox_bind_refund(text,uuid,uuid,text,bigint),
 public.academy_my_payment_records(uuid),public.academy_staff_commerce_status() from public,anon,authenticated;
grant execute on function public.academy_sandbox_reserve_checkout(uuid,uuid,text),public.academy_sandbox_reserve_refund(text,uuid,uuid),public.academy_my_payment_records(uuid),public.academy_staff_commerce_status() to authenticated;
grant execute on function public.academy_sandbox_bind_checkout(text,uuid,text,bigint,text),public.academy_sandbox_lookup(text,uuid,text),public.academy_sandbox_record_snapshot(text,uuid,text,text,text,bigint,text,text,text,jsonb),public.academy_sandbox_bind_refund(text,uuid,uuid,text,bigint) to anon,authenticated;
commit;
