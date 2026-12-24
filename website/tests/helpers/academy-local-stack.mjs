// Explicit local test tools only. Never import into the web application.
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {dirname,join,basename} from "node:path";
import {fileURLToPath} from "node:url";
import {createClient} from "@supabase/supabase-js";
import pg from "pg";

function httpOrigin(input,label){
  let url;
  try {url=new URL(input);} catch {throw new Error(label+" origin missing");}
  assert.ok(url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname)&&!!url.port&&Number(url.port)>=1024&&Number(url.port)<=65535&&!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash,label+" must be a bare loopback origin");
  url.hostname="127.0.0.1";
  return url.origin;
}
export async function loadAcademyLocalStack({privileged=true}={}){
  if(process.env.ACADEMY_REAL_BROWSER_TEST!=="1"||process.env.VERCEL_ENV)throw Error("Use only the explicitly opted-in local browser test.");
  const website=join(dirname(fileURLToPath(import.meta.url)),"../..");
  const directory=await realpath((await readFile(join(website,".env.academy-local-test-receipt"),"utf8")).trim());
  assert.match(basename(directory),/^r-p-real-supabase\.[A-Za-z0-9]+$/);
  const config=JSON.parse(await readFile(join(directory,"project/supabase/config.jsonc"),"utf8"));
  assert.equal(config.project_id,"realty-academy-local-test","Refusing an unidentified project");
  assert.equal(config.auth.enable_signup,false);
  const status=Object.fromEntries((await readFile(join(directory,"status.env"),"utf8")).split(/\r?\n/).flatMap(line=>{
    const match=/^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    return match?[[match[1],match[2].trim().replace(/^"|"$/g,"").replace(/^'|'$/g,"")]]:[];
  }));
  const api=httpOrigin(status.API_URL,"API"),mail=httpOrigin(status.MAILPIT_URL,"Mail");
  const key=status.PUBLISHABLE_KEY;
  assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||""),"Missing publishable key");
  if(!privileged)return {website,directory,api,mail,key};
  let dbUrl;
  try{dbUrl=new URL(status.DB_URL);}catch{throw Error("Local database URL missing or invalid");}
  assert.ok(["postgresql:","postgres:"].includes(dbUrl.protocol)&&["127.0.0.1","localhost"].includes(dbUrl.hostname)&&!!dbUrl.port&&Number(dbUrl.port)>=1024&&Number(dbUrl.port)<=65535&&dbUrl.pathname==="/postgres"&&!!dbUrl.username&&!!dbUrl.password&&!dbUrl.search&&!dbUrl.hash,"Refusing a non-local database");
  dbUrl.hostname="127.0.0.1";
  const secret=status.SECRET_KEY||status.SERVICE_ROLE_KEY;
  assert.ok(!!secret,"Missing privileged test key");
  const sdk=(credential)=>createClient(api,credential,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});
  const db=()=>new pg.Client({connectionString:dbUrl.toString(),ssl:false,connectionTimeoutMillis:10000,query_timeout:15000,statement_timeout:12000,application_name:"academy-browser-isolated"});
  return {website,directory,api,mail,key,service:sdk(secret),anon:sdk(key),db};
}
export function checked(result,label){
  if(result.error)throw Error(label+" failed ("+String(result.error.code||result.error.status||"provider error").replace(/[^A-Za-z0-9_ -]/g,"")+")");
  return result.data;
}
