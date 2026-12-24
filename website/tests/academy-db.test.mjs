import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Local Postgres WASM emulation: synthetic roles/JWT claims, no production project.
// Supabase real Auth/PostgREST/Storage integration still requires isolated staging tests.
const migration = await readFile(new URL('../supabase/migrations/202612060001_academy_foundation.sql', import.meta.url), 'utf8');
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002', ADMIN='00000000-0000-4000-8000-000000000003';
const C='10000000-0000-4000-8000-000000000001', D='10000000-0000-4000-8000-000000000002', M='20000000-0000-4000-8000-000000000001';
const PREVIEW='30000000-0000-4000-8000-000000000001', PAID='30000000-0000-4000-8000-000000000002', UNPUBLISHED='30000000-0000-4000-8000-000000000003';
const PRICE='40000000-0000-4000-8000-000000000001', ORDER='50000000-0000-4000-8000-000000000001', WRONG='50000000-0000-4000-8000-000000000002', EXPIRED='50000000-0000-4000-8000-000000000003';
const count = async (db, table) => Number((await db.query(`select count(*) as count from ${table}`)).rows[0].count);
const call = (db,order=ORDER,checkout='checkout-a',event='event-a',pay='payment-a',amount=1200,currency='INR')=>db.query('select public.academy_fulfill_verified_order($1,$2,$3,$4,$5,$6,$7) as result',[order,'synthetic',checkout,event,pay,amount,currency]).then(x=>x.rows[0].result);
async function actor(db,role,user='') {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.exec(`set role ${role}`);
}

test('academy schema: public catalogue, RLS, payment transaction and isolated progress', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;`);
    await db.exec(migration);
    await db.query('insert into auth.users(id) values ($1),($2),($3)',[A,B,ADMIN]);
    await db.query('insert into academy_private.admins(user_id) values ($1)',[ADMIN]);
    await db.query("insert into public.academy_courses(id,slug,title,status,published_at) values ($1,'synthetic-published','Synthetic published','published',now()),($2,'synthetic-draft','Synthetic draft','draft',null)",[C,D]);
    await db.query("insert into public.academy_modules(id,course_id,title,position,is_published) values($1,$2,'Example module',0,true)",[M,C]);
    await db.query("insert into public.academy_lessons(id,course_id,module_id,title,position,is_published,is_preview) values($1,$4,$5,'Sample preview',0,true,true),($2,$4,$5,'Paid lesson',1,true,false),($3,$4,$5,'Unpublished lesson',2,false,false)",[PREVIEW,PAID,UNPUBLISHED,C,M]);
    await db.query("insert into public.academy_lesson_content(lesson_id,course_id,body_text) values($1,$4,'preview synthetic'),($2,$4,'paid synthetic'),($3,$4,'draft synthetic')",[PREVIEW,PAID,UNPUBLISHED,C]);
    await db.query("insert into academy_private.lesson_media(lesson_id,provider,provider_asset_id,provider_playback_id) values($1,'synthetic','private-asset','private-playback')",[PAID]);
    await db.query("insert into public.academy_prices(id,course_id,currency,amount_minor,active,access_days) values($1,$2,'INR',1000,true,365)",[PRICE,C]);
    await db.query("insert into public.academy_orders(id,user_id,state,provider,provider_checkout_id,currency,subtotal_minor,tax_minor,total_minor) values($1,$4,'pending','synthetic','checkout-a','INR',1000,200,1200),($2,$5,'pending','synthetic','checkout-b','INR',1000,0,1000),($3,$5,'expired','synthetic','checkout-c','INR',1000,0,1000)",[ORDER,WRONG,EXPIRED,A,B]);
    await db.query("insert into public.academy_order_items(order_id,course_id,price_id,title_snapshot,amount_minor,access_days) values($1,$4,$5,'Example',1000,365),($2,$4,$5,'Example',1000,365),($3,$4,$5,'Example',1000,365)",[ORDER,WRONG,EXPIRED,C,PRICE]);
    await t.test('anonymous sees published summary and preview only',async()=>{
      await actor(db,'anon');
      assert.equal(await count(db,'public.academy_courses'),1);
      assert.equal(await count(db,'public.academy_lessons'),2);
      assert.deepEqual((await db.query('select body_text from public.academy_lesson_content')).rows,[{body_text:'preview synthetic'}]);
      assert.equal(await count(db,'public.academy_prices'),1);
      await assert.rejects(()=>count(db,'public.academy_orders'),/permission denied/i);
      await assert.rejects(()=>count(db,'academy_private.lesson_media'),/permission denied/i);
      await assert.rejects(()=>call(db),/permission denied/i);
    });
    await t.test('learner cannot grant own entitlement or forge payment/progress',async()=>{
      await actor(db,'authenticated',A);
      assert.equal(await count(db,'public.academy_orders'),1);
      assert.equal(await count(db,'public.academy_order_items'),1);
      assert.equal(await count(db,'public.academy_entitlements'),0);
      await assert.rejects(()=>db.query('update public.academy_orders set state=\'paid\' where id=$1',[ORDER]),/permission denied/i);
      await assert.rejects(()=>call(db),/permission denied/i);
      await assert.rejects(()=>db.query('insert into academy_private.admins(user_id) values($1)',[A]),/permission denied/i);
      await assert.rejects(()=>db.query('insert into public.academy_progress(user_id,lesson_id,course_id) values($1,$2,$3)',[A,PAID,C]),/row-level security/i);
      await db.query("insert into public.academy_profiles(user_id,display_name) values($1,'Synthetic learner')",[A]);
      await assert.rejects(()=>db.query("insert into public.academy_profiles(user_id,display_name) values($1,'Impersonation')",[B]),/row-level security/i);
    });
    await t.test('staff read drafts, but direct publication and role assignment denied',async()=>{
      await actor(db,'authenticated',ADMIN);
      assert.equal(await count(db,'public.academy_courses'),2);
      assert.equal(await count(db,'public.academy_lesson_content'),3);
      await assert.rejects(()=>db.query("update public.academy_courses set status='published' where id=$1",[D]),/permission denied/i);
      await assert.rejects(()=>call(db),/permission denied/i);
    });
    await t.test('trusted verified amount and IDs required; no write on mismatch',async()=>{
      await actor(db,'service_role');
      await assert.rejects(()=>call(db,ORDER,'checkout-a','mismatch','p',1199),/does not match order/);
      await assert.rejects(()=>call(db,ORDER,'checkout-x','bad-id','p'),/does not match order/);
      await assert.rejects(()=>call(db,ORDER,'checkout-a','bad-currency','p',1200,'AED'),/does not match order/);
      await assert.rejects(()=>call(db,EXPIRED,'checkout-c','late','p-late',1000),/reconciliation required/);
      assert.equal(await count(db,'academy_private.payment_events'),0);
      assert.equal(await count(db,'public.academy_entitlements'),0);
    });
    await t.test('verified fulfilment atomic and idempotent',async()=>{
      await actor(db,'service_role');
      assert.equal(await call(db),'fulfilled');
      assert.equal(await call(db),'already_processed');
      assert.equal(await call(db,ORDER,'checkout-a','event-next'),'already_fulfilled');
      assert.equal(await count(db,'academy_private.payments'),1);
      assert.equal(await count(db,'public.academy_entitlements'),1);
      await assert.rejects(()=>call(db,WRONG,'checkout-b','event-a','payment-b',1000),/event replay mismatch/);
      await assert.rejects(()=>call(db,WRONG,'checkout-b','event-other','payment-a',1000),/duplicate key/i);
      await assert.rejects(()=>call(db,ORDER,'checkout-a','event-new','payment-other'),/paid order payment mismatch/);
      assert.equal(await count(db,'academy_private.payment_events'),2);
      assert.equal(await count(db,'public.academy_entitlements'),1);
      assert.equal((await db.query('select state from public.academy_orders where id=$1',[WRONG])).rows[0].state,'pending');
    });
    await t.test('only entitled buyer accesses content and own progress',async()=>{
      await actor(db,'authenticated',A);
      assert.deepEqual((await db.query('select body_text from public.academy_lesson_content order by body_text')).rows,[{body_text:'paid synthetic'},{body_text:'preview synthetic'}]);
      assert.equal(await count(db,'public.academy_entitlements'),1);
      await db.query('insert into public.academy_progress(user_id,lesson_id,course_id,position_seconds) values($1,$2,$3,15)',[A,PAID,C]);
      await db.query('update public.academy_progress set position_seconds=30 where user_id=$1 and lesson_id=$2',[A,PAID]);
      assert.equal((await db.query('select position_seconds from public.academy_progress')).rows[0].position_seconds,30);
      await assert.rejects(()=>db.query('insert into public.academy_progress(user_id,lesson_id,course_id) values($1,$2,$3)',[A,UNPUBLISHED,C]),/row-level security/i);
      await assert.rejects(()=>db.query('insert into public.academy_progress(user_id,lesson_id,course_id) values($1,$2,$3)',[B,PREVIEW,C]),/row-level security/i);
      await assert.rejects(()=>count(db,'academy_private.lesson_media'),/permission denied/i);
      await actor(db,'authenticated',B);
      assert.equal(await count(db,'public.academy_orders'),2);
      assert.equal(await count(db,'public.academy_profiles'),0);
      assert.equal(await count(db,'public.academy_progress'),0);
      assert.equal(await count(db,'public.academy_entitlements'),0);
      assert.equal(await count(db,'public.academy_lesson_content'),1);
    });
    await t.test('expired and revoked access fails closed',async()=>{
      await actor(db,'service_role');
      await db.query("update public.academy_entitlements set granted_at=now()-interval '2 days',expires_at=now()-interval '1 day' where user_id=$1",[A]);
      await actor(db,'authenticated',A);
      assert.equal(await count(db,'public.academy_lesson_content'),1);
      const failed=await db.query('update public.academy_progress set position_seconds=99 where user_id=$1 returning position_seconds',[A]);
      assert.equal(failed.rows.length,0);
      await actor(db,'service_role');
      await db.query('update public.academy_entitlements set expires_at=null,revoked_at=now() where user_id=$1',[A]);
      await actor(db,'authenticated',A);
      assert.equal(await count(db,'public.academy_lesson_content'),1);
    });
  } finally { await db.close(); }
});
