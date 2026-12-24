// Test-only HTTP shim: actual embedded PostgreSQL migrations and RLS, simulated
// Auth and limited PostgREST wire shapes. NOT native Supabase acceptance.
import assert from "node:assert/strict";
import http from "node:http";
import {randomUUID,randomBytes} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {PGlite} from "@electric-sql/pglite";

const signatures={
 academy_has_course_access:["p_course_id"],academy_is_staff:[],
 academy_checkout_quote:["p_course_id","p_price_id"],
 academy_sandbox_reserve_checkout:["p_course","p_price","p_capability"],
 academy_sandbox_bind_checkout:["p_capability","p_order","p_checkout","p_amount","p_currency"],
 academy_sandbox_lookup:["p_capability","p_order","p_checkout"],
 academy_sandbox_lookup_payment:["p_capability","p_payment"],
 academy_sandbox_record_snapshot:["p_capability","p_order","p_checkout","p_event","p_digest","p_amount","p_currency","p_state","p_payment","p_refunds"],
 academy_sandbox_reserve_refund:["p_capability","p_order","p_request"],
 academy_sandbox_bind_refund:["p_capability","p_order","p_request","p_refund","p_amount"],
 academy_my_payment_records:["p_order"],academy_staff_commerce_status:[]
};
const tables={
 academy_courses:["id","slug","title","summary","status","published_at"],
 academy_prices:["id","course_id","active"],
 academy_modules:["id","course_id","is_published"],
 academy_lessons:["id","course_id","module_id","title","kind","duration_seconds","is_published"],
 academy_lesson_content:["lesson_id","course_id","body_text","transcript_text"],
 academy_progress:["user_id","lesson_id","completed_at","position_seconds"]
};
export async function startEmbeddedCommerceDatabase(){
 assert.equal(process.env.ACADEMY_COMMERCE_EMBEDDED_TEST,"1");assert.ok(!process.env.VERCEL_ENV);
 const website=join(dirname(fileURLToPath(import.meta.url)),"../.."),db=new PGlite(),fixture={},users=new Map(),issued=new Map(),tokens=new Map();
 const key="sb_publishable_"+randomBytes(20).toString("hex"),port=3117,api="http://127.0.0.1:"+port;
 try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key);");
 const dir=join(website,"supabase/migrations");
 for(const file of (await readdir(dir)).filter(n=>n.endsWith(".sql")).sort()){
  await db.exec(await readFile(join(dir,file),"utf8"));await db.query("insert into supabase_migrations.schema_migrations values($1)",[file.slice(0,12)]);
 }
 for(const name of ["learner","staff","other"]){
  const id=randomUUID(),email="academy-browser-"+name+"-"+randomBytes(4).toString("hex")+"@example.invalid";
  fixture[name+"Id"]=id;fixture[name+"Email"]=email;
  await db.query("insert into auth.users values($1,$2)",[id,email]);
  users.set(email,{id,email,aud:"authenticated",role:"authenticated",app_metadata:{provider:"email",providers:["email"]},user_metadata:{},created_at:new Date().toISOString()});
 }
 await db.query("insert into academy_private.admins(user_id) values($1)",[fixture.staffId]);
 const json=(res,value,status=200)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(value));};
 const err=(res,message,status=403,code="42501")=>json(res,{message,code,error_code:code,details:null,hint:null},status);
 const segment=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 async function reqBody(req){let value="";for await(const x of req){value+=x.toString();if(value.length>100000)throw Error(" oversized");}return JSON.parse(value||"{}");}
 let queue=Promise.resolve();
 function serial(fn){const pending=queue.then(fn);queue=pending.catch(()=>{});return pending;}
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,api);
   if(req.headers.host!=="127.0.0.1:"+port||u.origin!==api||req.headers.apikey!==key)return err(res,"Isolated fixture only");
   const token=(req.headers.authorization??"").replace(/^Bearer /i,""),identity=tokens.get(token);
   if(u.pathname==="/auth/v1/verify"&&req.method==="POST"){
    const b=await reqBody(req),user=users.get(b.email);
    if(!user||issued.get(b.email)!==b.token||b.type!=="email")return err(res,"Synthetic code invalid",400,"otp_expired");
    issued.delete(b.email);const exp=Math.floor(Date.now()/1000)+3600;
    const access_token=[segment({alg:"HS256",typ:"JWT"}),segment({sub:user.id,exp,role:"authenticated",aud:"authenticated"}),randomBytes(32).toString("base64url")].join(".");
    tokens.set(access_token,user);
    return json(res,{access_token,refresh_token:randomUUID(),expires_in:3600,expires_at:exp,token_type:"bearer",user});
   }
   if(u.pathname==="/auth/v1/user")return identity?json(res,identity):err(res,"Synthetic session required",401,"bad_jwt");
   if(u.pathname==="/auth/v1/logout"){tokens.delete(token);res.writeHead(204);return res.end();}
   if(!u.pathname.startsWith("/rest/v1/")||(!identity&&token!==key))return err(res,"Fixture authentication required",401,"bad_jwt");
   const b=req.method==="POST"?await reqBody(req):null;
   return await serial(async()=>{
    try{
     await db.query("select set_config('request.jwt.claim.sub',$1,false)",[identity?.id??""]);
     await db.exec(identity?"set role authenticated":"set role anon");
     if(u.pathname.startsWith("/rest/v1/rpc/")&&req.method==="POST"){
      const fn=u.pathname.slice(13),args=signatures[fn];
      if(!Array.isArray(args)||Object.keys(b).some(k=>!args.includes(k))||args.some(k=>!Object.hasOwn(b,k)))return err(res,"RPC outside fixture");
      const params=args.map(k=>k==="p_refunds"?JSON.stringify(b[k]):b[k]);
      const result=await db.query("select public."+fn+"("+args.map((k,i)=>k+" => $"+(i+1)).join(",")+") as value",params);
      return json(res,result.rows[0].value);
     }
     const table=u.pathname.slice(9),cols=tables[table];
     if(req.method!=="GET"||!Array.isArray(cols))return err(res,"Table outside fixture");
     const selects=u.searchParams.get("select")?.split(",")??[];
     if(!selects.length||selects.some(c=>!cols.includes(c)))return err(res,"Columns outside fixture");
     const where=[],values=[];
     for(const [k,v] of u.searchParams){
      if(["select","limit"].includes(k))continue;
      if(!cols.includes(k)||!(/^(eq|lte)\./.test(v)))return err(res,"Filter outside fixture");
      values.push(v.slice(v.indexOf(".")+1));where.push(k+(v.startsWith("eq.")?" = ":" <= ")+"$"+values.length);
     }
     const limit=u.searchParams.get("limit");if(limit&&(!/^\d{1,3}$/.test(limit)||Number(limit)>100))return err(res,"Limit outside fixture");
     const result=await db.query("select "+selects.join(",")+" from public."+table+(where.length?" where "+where.join(" and "):"")+(limit?" limit "+Number(limit):""),values);
     return json(res,result.rows);
    }catch(e){return err(res,"Embedded SQL rejected fixture request",400,String(e.code??"PGRST000"));}
    finally{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub','',false)");}
   });
  }catch{return err(res,"Invalid fixture request",400);}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});
 const service={auth:{admin:{generateLink:async({email})=>{
  if(!users.has(email))return {error:{code:"invalid_synthetic_user"}};
  const code=""+(100000+randomBytes(3).readUIntBE(0,3)%900000);issued.set(email,code);return {data:{properties:{email_otp:code}},error:null};
 }}}};
 const pg={query:async(sql,params=[])=>{const result=await db.query(sql,params);return {...result,rowCount:result.rows.length||result.affectedRows||0};},end:async()=>{}};
 return {s:{website,api,key,service,db:()=>pg},fixture,close:async()=>{await new Promise(resolve=>server.close(resolve));await db.close();}};
 }catch(e){await db.close();throw e;}
}
