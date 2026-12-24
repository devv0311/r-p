// Test-only guarded preload for the exact fixed Razorpay API origin.
if(process.env.ACADEMY_LOCAL_RAZORPAY_MOCK!=="1"||process.env.VERCEL_ENV||
 process.env.ACADEMY_COMMERCE_PROVIDER!=="razorpay-test"||process.env.ACADEMY_RAZORPAY_TEST_ENABLED!=="1"||
 process.env.ACADEMY_RAZORPAY_KEY_ID!=="rzp_test_AcademyOfflineFixture"||process.env.ACADEMY_COMMERCE_API_SECRET!=="AcademyOfflineKeyNotReal123"||
 process.env.ACADEMY_COMMERCE_WEBHOOK_SECRET!=="d".repeat(64)||process.env.ACADEMY_COMMERCE_ORIGIN!=="http://127.0.0.1:3115"||
 process.env.ACADEMY_SUPABASE_URL!=="http://127.0.0.1:3117"||process.env.ACADEMY_SUPABASE_LOCAL_TEST!=="1"||process.env.ACADEMY_COMMERCE_API_ORIGIN)throw Error("Refusing nonlocal Razorpay fixture");
const original=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const u=new URL(typeof input==="string"||input instanceof URL?input:input.url);
 if(u.origin==="https://api.razorpay.com"){
  const r=new Request(input,init);
  if(r.headers.get("authorization")!=="Basic "+Buffer.from("rzp_test_AcademyOfflineFixture:AcademyOfflineKeyNotReal123").toString("base64")||u.username||u.password)throw Error("Unexpected Razorpay fixture credential");
  return original("http://127.0.0.1:3116"+u.pathname+u.search,{method:r.method,headers:r.headers,...(!["GET","HEAD"].includes(r.method)?{body:await r.text()}:{}),redirect:"error",signal:r.signal});
 }
 if(u.protocol==="http:"&&u.hostname==="127.0.0.1"&&["3115","3116","3117"].includes(u.port))return original(input,init);
 throw Error("Offline Razorpay qualification forbids external fetch");
};
