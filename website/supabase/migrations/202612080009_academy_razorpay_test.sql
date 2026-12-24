-- Add a strictly test-only Indian gateway candidate. Keep prior applied
-- migrations immutable. Existing guards, roles and financial semantics stay.
begin;
alter table academy_private.commerce_adapter_control drop constraint commerce_adapter_control_provider_check;
alter table academy_private.commerce_adapter_control add constraint commerce_adapter_control_provider_check check(provider in ('local-sandbox','stripe-test','razorpay-test'));
alter table academy_private.checkout_attempts drop constraint checkout_attempts_provider_check;
alter table academy_private.checkout_attempts add constraint checkout_attempts_provider_check check(provider in ('local-sandbox','stripe-test','razorpay-test'));
alter table academy_private.checkout_attempts drop constraint checkout_attempts_check;
alter table academy_private.checkout_attempts add constraint checkout_attempts_bound_checkout_id_check check(
 (provider='local-sandbox' and bound_checkout_id ~ '^sandbox_[a-zA-Z0-9_]{8,120}$') or
 (provider='stripe-test' and bound_checkout_id ~ '^cs_test_[a-zA-Z0-9]{8,180}$') or
 (provider='razorpay-test' and bound_checkout_id ~ '^plink_[A-Za-z0-9]{8,120}$'));
alter table academy_private.commerce_event_receipts drop constraint commerce_event_receipts_provider_check;
alter table academy_private.commerce_event_receipts add constraint commerce_event_receipts_provider_check check(provider in ('local-sandbox','stripe-test','razorpay-test'));
create unique index academy_razorpay_event_digest on academy_private.commerce_event_receipts(event_digest) where provider='razorpay-test';

create or replace function public.academy_sandbox_bind_checkout(p_capability text,p_order uuid,p_checkout text,p_amount bigint,p_currency text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.academy_orders%rowtype;a academy_private.checkout_attempts%rowtype;v_provider text;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if p_checkout is null or (v_provider='local-sandbox' and p_checkout !~ '^sandbox_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and p_checkout !~ '^cs_test_[a-zA-Z0-9]{8,180}$') or (v_provider='razorpay-test' and p_checkout !~ '^plink_[A-Za-z0-9]{8,120}$') then raise exception 'Invalid provider reference';end if;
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

create or replace function public.academy_sandbox_record_snapshot(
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
 -- Razorpay event-id is a transport header, not part of signed body.
 -- Reject replay with a changed header by locking and deduplicating the
 -- verified raw-body digest across event ids; manual reconciliation hashes
 -- its normalized snapshot and remains independently idempotent.
 if v_provider='razorpay-test' then
  perform pg_advisory_xact_lock(hashtextextended(v_provider||':digest:'||p_digest,0));
  select * into receipt from academy_private.commerce_event_receipts where provider=v_provider and event_digest=p_digest;
  if found then
   if receipt.order_id is distinct from p_order then raise exception 'Event replay mismatch';end if;
   return 'replayed';
  end if;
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
 if p_payment is null or (v_provider='local-sandbox' and p_payment !~ '^sandboxpay_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and p_payment !~ '^pi_[a-zA-Z0-9]{8,180}$') or (v_provider='razorpay-test' and p_payment !~ '^pay_[A-Za-z0-9]{8,120}$') then raise exception 'Invalid payment reference';end if;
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
  if jsonb_typeof(item) is distinct from 'object' or v_refund_id is null or ((v_provider='local-sandbox' and v_refund_id !~ '^sandboxrefund_[a-zA-Z0-9_]{8,120}$') or (v_provider='stripe-test' and v_refund_id !~ '^re_[a-zA-Z0-9]{8,180}$') or (v_provider='razorpay-test' and v_refund_id !~ '^rfnd_[A-Za-z0-9]{8,120}$'))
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

create or replace function public.academy_sandbox_bind_refund(p_capability text,p_order uuid,p_request uuid,p_refund text,p_amount bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_provider text; o public.academy_orders%rowtype; q academy_private.commerce_refund_requests%rowtype;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if v_provider not in ('stripe-test','razorpay-test') or p_refund is null or (v_provider='stripe-test' and p_refund !~ '^re_[a-zA-Z0-9]{8,180}$') or (v_provider='razorpay-test' and p_refund !~ '^rfnd_[A-Za-z0-9]{8,120}$') then raise exception 'Invalid test refund binding';end if;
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

create or replace function public.academy_my_payment_records(p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign-in required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(x.row order by x.created_at desc) from (
 select o.created_at,jsonb_build_object('id',o.id,'state',o.state,'currency',o.currency,'subtotal_minor',o.subtotal_minor,'tax_minor',o.tax_minor,
 'total_minor',o.total_minor,'created_at',o.created_at,'paid_at',o.paid_at,'test',o.provider in ('local-sandbox','stripe-test','razorpay-test'),'managed',a.order_id is not null,
 'course_id',i.course_id,'title',i.title_snapshot,'access_days',i.access_days,
 'refunded_minor',coalesce((select sum(r.amount_minor) from academy_private.refunds r join academy_private.payments p on p.id=r.payment_id where p.order_id=o.id and r.state='succeeded'),0)) as row
 from public.academy_orders o join public.academy_order_items i on i.order_id=o.id left join academy_private.checkout_attempts a on a.order_id=o.id
 where o.user_id=auth.uid() and (p_order is null or o.id=p_order) order by o.created_at desc limit 100) x),'[]'::jsonb);
end $$;
-- Narrow capability-bound lookup of an already verified Razorpay payment.
-- This covers refund/dispute callbacks even if the provider link list does
-- not include its refunded payment anymore. No learner/staff direct access.
create function public.academy_sandbox_lookup_payment(p_capability text,p_payment text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_provider text; v_order uuid;
begin
 v_provider:=academy_private.require_commerce_capability(p_capability);
 if v_provider<>'razorpay-test' or p_payment is null or p_payment !~ '^pay_[A-Za-z0-9]{8,120}$' then raise exception 'Invalid test payment reference';end if;
 select p.order_id into v_order from academy_private.payments p join academy_private.checkout_attempts a on a.order_id=p.order_id
 where p.provider=v_provider and p.provider_payment_id=p_payment and a.provider=v_provider and a.bound_checkout_id is not null;
 return academy_private.commerce_order_snapshot(v_order);
end $$;
revoke all on function public.academy_sandbox_lookup_payment(text,text) from public,anon,authenticated;
grant execute on function public.academy_sandbox_lookup_payment(text,text) to anon,authenticated;
commit;
