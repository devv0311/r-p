// Explicit local synthetic Mux contract; no provider request leaves the process.
// The actual Supabase calls remain genuine and loopback only.
// CommonJS is required for the guarded Node --require preload.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require("node:fs");
const path=require("node:path");
/* eslint-enable @typescript-eslint/no-require-imports */
if(process.env.ACADEMY_LOCAL_MUX_MOCK!=="1"||
  process.env.ACADEMY_MUX_API_TOKEN_ID!=="synthetic-mux-id"||
  process.env.ACADEMY_MUX_API_TOKEN_SECRET!=="synthetic-mux-secret"||
  process.env.ACADEMY_MUX_TEST_ASSETS!=="1"||process.env.VERCEL_ENV||
  !/^http:\/\/127[.]0[.]0[.]1:\d+$/.test(process.env.ACADEMY_SUPABASE_URL||"")||
  process.env.ACADEMY_SUPABASE_LOCAL_TEST!=="1"||
  process.env.ACADEMY_MEDIA_ORIGIN!=="http://127.0.0.1:3099"||
  path.basename(process.env.ACADEMY_LOCAL_MUX_STATE||"")!=="mux-ingest-mock.json"||
  !/^r-p-real-supabase[.][A-Za-z0-9]+$/.test(path.basename(path.dirname(process.env.ACADEMY_LOCAL_MUX_STATE||""))))
  throw Error("Refusing nonlocal Mux fixture");
const store=process.env.ACADEMY_LOCAL_MUX_STATE;
const read=()=>JSON.parse(fs.readFileSync(store,"utf8"));
const write=data=>fs.writeFileSync(store,JSON.stringify(data),{mode:0o600});
const originalFetch=globalThis.fetch;
const reply=(data,status=200)=>new Response(JSON.stringify({data}),{status,headers:{"Content-Type":"application/json"}});
globalThis.fetch=async function(input,init){
  const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  if(url.hostname!=="api.mux.com")return originalFetch(input,init);
  if(url.origin!=="https://api.mux.com"||url.search||url.hash)return reply(null,400);
  const headers=new Headers(init?.headers??(input instanceof Request?input.headers:undefined));
  if(headers.get("authorization")!=="Basic "+Buffer.from("synthetic-mux-id:synthetic-mux-secret").toString("base64"))return reply(null,401);
  const method=init?.method??(input instanceof Request?input.method:"GET");
  const state=read(),{upload,asset,playback}=state;
  if(url.pathname==="/video/v1/uploads"&&method==="POST"){
    const body=JSON.parse(typeof init?.body==="string"?init.body:await input.text());
    if(state.job||body.test!==true||body.new_asset_settings?.test!==true||body.cors_origin!=="http://127.0.0.1:3099"||body.timeout!==900||
      JSON.stringify(body.new_asset_settings?.playback_policies)!=='["signed"]'||
      !/^[0-9a-f-]{36}$/.test(body.new_asset_settings?.passthrough||""))return reply(null,400);
    state.job=body.new_asset_settings.passthrough;state.creates=(state.creates??0)+1;write(state);
    return reply({id:upload,test:true,status:"waiting",new_asset_settings:{passthrough:state.job,playback_policies:["signed"]},
      url:"https://storage.googleapis.com/academy-local-fixture/synthetic-video?token=local-test-only"});
  }
  if(url.pathname==="/video/v1/uploads/"+upload&&method==="GET"){
    return reply({id:upload,test:true,new_asset_settings:{passthrough:state.job,playback_policies:["signed"]},
      status:state.phase==="waiting"?"waiting":"asset_created",...(state.phase==="waiting"?{}:{asset_id:asset})});
  }
  if(url.pathname==="/video/v1/assets/"+asset&&method==="GET"){
    return reply({id:asset,upload_id:upload,passthrough:state.job,test:true,status:state.phase==="processing"?"preparing":"ready",
      duration:2.5,playback_ids:[{id:playback,policy:"signed"}],tracks:state.phase==="ready"?[{type:"text",text_type:"subtitles",status:"ready",language_code:"en"}]:[]});
  }
  return reply(null,404);
};
