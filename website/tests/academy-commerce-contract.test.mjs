import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {randomUUID,createHmac} from "node:crypto";
import ts from "typescript";
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const uri=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
const src=async name=>compile(await readFile(new URL("../src/lib/academy/"+name+".ts",import.meta.url),"utf8"));
const inputUri=uri(await src("input")),contractUri=uri((await src("commerce-contract")).replace('"./input"',JSON.stringify(inputUri))),providerUri=uri(await src("provider-config"));
const c=await import(contractUri),stripe=await import(uri((await src("stripe-test-contract")).replace('"./input"',JSON.stringify(inputUri)).replace('"./commerce-contract"',JSON.stringify(contractUri))));
const {sandboxCommerceConfig,stripePreviewWebhookConfig}=await import(uri((await src("commerce-config")).replace('"./provider-config"',JSON.stringify(providerUri)).replace('"./commerce-contract"',JSON.stringify(contractUri))));
const {verifySandboxSignature,verifyStripeTestSignature}=await import(uri(await src("commerce-signature")));
const ref=randomUUID(),checkout="cs_test_ABC123456789",pi="pi_ABC123456789",charge="ch_ABC123456789";
const session={object:"checkout.session",id:checkout,livemode:false,client_reference_id:ref,metadata:{academy_reference:ref},mode:"payment",ui_mode:"hosted_page",amount_subtotal:1000,amount_total:1000,currency:"usd",status:"complete",payment_status:"paid",payment_intent:pi,url:null};
const intent={object:"payment_intent",id:pi,livemode:false,status:"succeeded",amount:1000,amount_received:1000,currency:"usd",metadata:{academy_reference:ref},latest_charge:charge};
const capture={object:"charge",id:charge,livemode:false,payment_intent:pi,paid:true,captured:true,amount:1000,amount_captured:1000,currency:"usd",disputed:false,amount_refunded:0};
const refunds={object:"list",has_more:false,data:[]};
const base={ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_COMMERCE_ENABLED:"1",NODE_ENV:"development",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:"http://127.0.0.1:23419",ACADEMY_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",ACADEMY_COMMERCE_ORIGIN:"http://127.0.0.1:3115",ACADEMY_COMMERCE_API_ORIGIN:"http://127.0.0.1:3116",ACADEMY_COMMERCE_PROVIDER:"local-sandbox",ACADEMY_COMMERCE_CAPABILITY:"a".repeat(64),ACADEMY_COMMERCE_WEBHOOK_SECRET:"b".repeat(64),ACADEMY_COMMERCE_API_SECRET:"c".repeat(64)};
test("both test adapters reject production, hosted Supabase, live keys, unsafe origins and shared secrets",()=>{
 assert.ok(sandboxCommerceConfig(base));assert.equal(sandboxCommerceConfig({...base,NODE_ENV:"production"}),null);assert.equal(sandboxCommerceConfig({...base,VERCEL_ENV:"preview"}),null);
 assert.equal(sandboxCommerceConfig({...base,ACADEMY_COMMERCE_API_ORIGIN:"https://evil.example"}),null);
 assert.equal(sandboxCommerceConfig({...base,ACADEMY_COMMERCE_API_SECRET:base.ACADEMY_COMMERCE_CAPABILITY}),null);
 const st={...base,ACADEMY_COMMERCE_PROVIDER:"stripe-test",ACADEMY_COMMERCE_API_ORIGIN:"",ACADEMY_STRIPE_TEST_ENABLED:"1",ACADEMY_COMMERCE_API_SECRET:"sk_test_"+"x".repeat(24),ACADEMY_COMMERCE_WEBHOOK_SECRET:"whsec_"+"y".repeat(24)};
 assert.equal(sandboxCommerceConfig(st).gateway,"https://api.stripe.com");assert.equal(sandboxCommerceConfig({...st,ACADEMY_COMMERCE_API_SECRET:"sk_live_"+"x".repeat(24)}),null);
 assert.equal(sandboxCommerceConfig({...st,ACADEMY_STRIPE_TEST_ENABLED:"0"}),null);
});
test("Stripe hosted checkout request canonical minor units, test-only return and no customer/card data",()=>{
 const params=stripe.stripeCheckoutCreate({order_id:ref,currency:"USD",amount_minor:1000},"http://127.0.0.1:3115");
 assert.equal(params.get("ui_mode"),"hosted_page");assert.equal(params.get("line_items[0][price_data][unit_amount]"),"1000");
 assert.equal(params.get("payment_intent_data[metadata][academy_reference]"),ref);assert.equal(params.get("automatic_tax[enabled]"),"false");assert.equal(params.get("adaptive_pricing[enabled]"),"false");
 assert.equal(params.get("success_url"),"http://127.0.0.1:3115/academy/orders/"+ref);
 assert.equal(params.get("allowed_payment_method_types[0]"),"card");
 assert.equal(params.has("payment_method_types[0]"),false);
 assert.equal(params.has("customer_email"),false);
 assert.ok(stripe.safeStripeCheckoutUrl("https://checkout.stripe.com/c/pay/"+checkout+"#test",checkout));
 assert.ok(stripe.safeStripeCheckoutUrl("https://checkout.stripe.com/g/pay/"+checkout+"#test",checkout));
 assert.equal(stripe.safeStripeCheckoutUrl("https://checkout.stripe.com/g/pay/"+checkout+"/extra",checkout),null);
 assert.equal(stripe.safeStripeCheckoutUrl("https://checkout.stripe.com.evil.example/c/pay/"+checkout,checkout),null);
 assert.equal(stripe.safeStripeCheckoutUrl("https://checkout.stripe.com/c/pay/cs_live_invalid123",checkout),null);
 assert.equal(c.safeSandboxCheckoutUrl("http://127.0.0.1:3116/pay/sandbox_12345678","http://127.0.0.1:3116","sandbox_12345678"),"http://127.0.0.1:3116/pay/sandbox_12345678");
});
test("Stripe authoritative checkout/intent/charge/refund normalization rejects live and mismatched capture",()=>{
 const normalized=stripe.stripeSession(session);assert.ok(normalized);
 assert.equal(stripe.stripeSession({...session,livemode:true}),null);
 assert.equal(stripe.stripeSession({...session,amount_subtotal:900}),null);
 assert.equal(stripe.stripeSession({...session,metadata:{academy_reference:randomUUID()}}),null);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,capture,refunds).state,"paid");
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,{...intent,amount_received:999},capture,refunds),null);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,{...capture,captured:false},refunds),null);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,{...capture,disputed:true},refunds).state,"disputed");
 const re={object:"refund",id:"re_example123456",payment_intent:pi,charge,currency:"usd",amount:250,status:"succeeded"};
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,{...capture,amount_refunded:250},{...refunds,data:[re]}).refunds[0].amount_minor,250);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,capture,{...refunds,data:[re]}),null);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,capture,{...refunds,has_more:true}),null);
 assert.equal(stripe.stripeCheckoutSnapshot(normalized,intent,{...capture,amount_refunded:250},{...refunds,data:[{...re,livemode:true}]}),null);
 const refundEvent={object:"event",id:"evt_refundexample123",livemode:false,type:"refund.created",data:{object:re}};
 assert.equal(stripe.parseStripeEvent(refundEvent).payment,pi);
 assert.equal(stripe.parseStripeEvent({...refundEvent,livemode:true}),null);
 assert.equal(stripe.parseStripeEvent({...refundEvent,data:{object:{...re,livemode:true}}}),null);
 const expired=stripe.stripeSession({...session,status:"expired",payment_status:"unpaid",payment_intent:null});
 assert.equal(stripe.stripeCheckoutSnapshot(expired).state,"expired");
});
test("signed webhooks validate raw bytes, timestamp, rotated signatures and test event identity",()=>{
 const now=1800000000,secret="whsec_"+"x".repeat(32),raw=Buffer.from(JSON.stringify({id:"evt_testexample123",object:"event",livemode:false,type:"checkout.session.completed",data:{object:session}}));
 const sig=createHmac("sha256",secret).update(now+".").update(raw).digest("hex");
 assert.equal(verifyStripeTestSignature(raw,"t="+now+",v1="+"0".repeat(64)+",v1="+sig,secret,now),true);
 assert.equal(verifyStripeTestSignature(raw,"t="+now+",t="+now+",v1="+sig,secret,now),false);
 assert.equal(verifyStripeTestSignature(raw,"t="+now+",v1="+sig,secret,now+301),false);
 assert.equal(verifyStripeTestSignature(Buffer.concat([raw,Buffer.from(" ")]),"t="+now+",v1="+sig,secret,now),false);
 assert.equal(stripe.parseStripeEvent(JSON.parse(raw)).checkout,checkout);assert.equal(stripe.parseStripeEvent({...JSON.parse(raw),livemode:true}),null);
 assert.equal(stripe.parseStripeEvent({...JSON.parse(raw),account:"acct_other"}),null);
 const local="b".repeat(64),ls=createHmac("sha256",local).update(now+".").update(raw).digest("hex");
 assert.equal(verifySandboxSignature(raw,"t="+now+",v1="+ls,local,now),true);assert.equal(verifySandboxSignature(raw,"t="+(now-400)+",v1="+ls,local,now),false);
});

const previewOrigin = "https://academy-test-branch.vercel.app";
const previewUrl = previewOrigin + "/api/academy/commerce/stripe";
const previewEnv = {
 NODE_ENV: "production",
 VERCEL: "1",
 VERCEL_ENV: "preview",
 VERCEL_TARGET_ENV: "preview",
 VERCEL_BRANCH_URL: "academy-test-branch.vercel.app",
 VERCEL_PROJECT_PRODUCTION_URL: "academy-production.vercel.app",
 ACADEMY_ENABLED: "1",
 ACADEMY_STRIPE_PREVIEW_WEBHOOK_ENABLED: "1",
 ACADEMY_STRIPE_PREVIEW_ORIGIN: previewOrigin,
 ACADEMY_STRIPE_PREVIEW_SUPABASE_URL: "https://testproject.supabase.co",
 ACADEMY_STRIPE_PREVIEW_SUPABASE_KEY: "sb_publishable_fixture",
 ACADEMY_STRIPE_PREVIEW_CAPABILITY: "a".repeat(64),
 ACADEMY_STRIPE_PREVIEW_API_KEY: "rk_test_" + "x".repeat(24),
 ACADEMY_STRIPE_PREVIEW_SIGNING_SECRET: "whsec_" + "y".repeat(24),
};

test("only the designated Stripe preview webhook can use the staging credentials", () => {
 const cfg = stripePreviewWebhookConfig(previewEnv, previewUrl);
 assert.equal(cfg.provider, "stripe-test");
 assert.equal(cfg.auth.localTest, false);
 assert.equal(sandboxCommerceConfig({...base, ...previewEnv}), null);
 const rejected = [
  {VERCEL_ENV: "production"}, {VERCEL_TARGET_ENV: "production"}, {VERCEL: undefined},
  {NODE_ENV: "development"}, {ACADEMY_ENABLED: "0"}, {ACADEMY_STRIPE_PREVIEW_WEBHOOK_ENABLED: "0"},
  {VERCEL_BRANCH_URL: "other.vercel.app"}, {VERCEL_PROJECT_PRODUCTION_URL: previewEnv.VERCEL_BRANCH_URL},
  {ACADEMY_STRIPE_PREVIEW_SUPABASE_URL: "http://127.0.0.1:3117"},
  {ACADEMY_SUPABASE_URL: previewEnv.ACADEMY_STRIPE_PREVIEW_SUPABASE_URL + "/"},
  {ACADEMY_STRIPE_PREVIEW_API_KEY: "sk_test_" + "x".repeat(24)},
  {ACADEMY_STRIPE_PREVIEW_API_KEY: "rk_live_" + "x".repeat(24)},
  {ACADEMY_STRIPE_PREVIEW_CAPABILITY: ""}, {ACADEMY_STRIPE_PREVIEW_SIGNING_SECRET: ""},
 ];
 for (const change of rejected) {
  assert.equal(stripePreviewWebhookConfig({...previewEnv, ...change}, previewUrl), null);
 }
 for (const url of [previewUrl.replace("https:", "http:"), previewUrl + "?other", previewUrl + "/extra", previewUrl.replace("academy-test-branch", "other")]) {
  assert.equal(stripePreviewWebhookConfig(previewEnv, url), null);
 }
});

test("preview route verifies exact signed bytes before asking for a bound order", async (t) => {
 // Exercise the actual POST handler. Replace only the server's provider and
 // database operations so the test never contacts a hosted service.
 const calls = [];
 const server = uri(`
  export const COMMERCE_HEADERS = {"Cache-Control":"no-store"};
  export const commerceConfig = () => null;
  export const readBoundedBody = async req => Buffer.from(await req.arrayBuffer());
  export const stripeEventOrder = async (cfg, event) => {
   globalThis.previewCalls.push(["lookup", event.checkout]);
   return {order_id: "fixture"};
  };
  export const reconcileCheckout = async (cfg, order, receipt) => {
   globalThis.previewCalls.push(["record", receipt.id, receipt.digest]);
  };
 `);
 const dependencies = {
  "commerce-server": server,
  "commerce-config": uri((await src("commerce-config")).replace('"./provider-config"', JSON.stringify(providerUri)).replace('"./commerce-contract"', JSON.stringify(contractUri))),
  "commerce-contract": contractUri,
  "commerce-signature": uri(await src("commerce-signature")),
  "stripe-test-contract": uri((await src("stripe-test-contract")).replace('"./input"', JSON.stringify(inputUri)).replace('"./commerce-contract"', JSON.stringify(contractUri))),
 };
 let route = compile(await readFile(new URL("../src/app/api/academy/commerce/stripe/route.ts", import.meta.url), "utf8"));
 for (const [name, module] of Object.entries(dependencies)) {
  route = route.replace('"@/lib/academy/' + name + '"', JSON.stringify(module));
 }
 const {POST} = await import(uri(route));
 const prior = new Map(Object.keys(previewEnv).map(k => [k, process.env[k]]));
 globalThis.previewCalls = calls;
 t.after(() => {
  delete globalThis.previewCalls;
  for (const [k, value] of prior) {
   if (value === undefined) delete process.env[k];
   else process.env[k] = value;
  }
 });
 Object.assign(process.env, previewEnv);
 const event = {object: "event", id: "evt_testexample123", type: "checkout.session.completed", livemode: false, data: {object: session}};
 const raw = JSON.stringify(event);
 const sign = body => {
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", previewEnv.ACADEMY_STRIPE_PREVIEW_SIGNING_SECRET).update(timestamp + "." + body).digest("hex");
  return "t=" + timestamp + ",v1=" + digest;
 };
 const post = (body, signature, url = previewUrl) => POST(new Request(url, {method: "POST", body, headers: {"stripe-signature": signature}}));
 assert.equal((await post(raw, sign(raw), previewUrl.replace("https:", "http:"))).status, 404);
 assert.equal((await post(raw + " ", sign(raw))).status, 401);
 const live = JSON.stringify({...event, livemode: true});
 assert.equal((await post(live, sign(live))).status, 400);
 assert.deepEqual(calls, []);
 assert.equal((await post(raw, sign(raw))).status, 204);
 assert.equal(calls.length, 2);
 assert.deepEqual(calls[0], ["lookup", checkout]);
 assert.equal(calls[1][1], event.id);
 assert.match(calls[1][2], /^[a-f0-9]{64}$/);
});
