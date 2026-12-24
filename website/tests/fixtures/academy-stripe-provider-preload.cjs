// Guarded test-only Node preload. The production Stripe API origin remains
// fixed in application code. Intercept it only for an exact fake test key.
if(process.env.ACADEMY_LOCAL_STRIPE_MOCK!=="1"||process.env.VERCEL_ENV||
 process.env.ACADEMY_COMMERCE_PROVIDER!=="stripe-test"||process.env.ACADEMY_STRIPE_TEST_ENABLED!=="1"||
 process.env.ACADEMY_COMMERCE_API_SECRET!=="sk_test_academy_offline_fixture_not_real"||
 process.env.ACADEMY_COMMERCE_WEBHOOK_SECRET!=="whsec_academy_offline_fixture_not_real"||
 process.env.ACADEMY_COMMERCE_ORIGIN!=="http://127.0.0.1:3115"||
 process.env.ACADEMY_SUPABASE_URL!=="http://127.0.0.1:3117"||process.env.ACADEMY_SUPABASE_LOCAL_TEST!=="1"||
 process.env.ACADEMY_COMMERCE_API_ORIGIN)throw Error("Refusing nonlocal Stripe fixture");
const original=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const u=new URL(typeof input==="string"||input instanceof URL?input:input.url);
 if(u.origin==="https://api.stripe.com"){
  const r=new Request(input,init);
  if(r.headers.get("authorization")!=="Bearer sk_test_academy_offline_fixture_not_real"||u.username||u.password)throw Error("Unexpected Stripe fixture credential");
  return original("http://127.0.0.1:3116"+u.pathname+u.search,{method:r.method,headers:r.headers,...(!["GET","HEAD"].includes(r.method)?{body:await r.text()}:{}),redirect:"error",signal:r.signal});
 }
 if(u.protocol==="http:"&&u.hostname==="127.0.0.1"&&["3115","3116","3117"].includes(u.port))return original(input,init);
 throw Error("Offline Stripe qualification forbids external fetch");
};
