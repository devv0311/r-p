// Local-only genuine provider web preview; reads only the publishable key.
// The CLI's secret/DB credentials remain in its private test receipt.
import {spawn} from "node:child_process";
import {join} from "node:path";
import {loadAcademyLocalStack} from "../tests/helpers/academy-local-stack.mjs";
const stack=await loadAcademyLocalStack({privileged:false});
const env={...process.env,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_AUTH_ENABLED:"1",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:stack.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:stack.key};
delete env.NODE_OPTIONS;
delete env.VERCEL_ENV;
delete env.ACADEMY_REAL_BROWSER_TEST;
for(const name of Object.keys(env)){
  if(/^(?:ACADEMY_)?SUPABASE_(?:SECRET_KEY|SERVICE_ROLE_KEY|DB_PASSWORD|ACCESS_TOKEN|JWT_SECRET)$/.test(name))delete env[name];
}
// No secret credential is passed to the web application.
const child=spawn(process.execPath,[join(stack.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3099"],{cwd:stack.website,env,stdio:"inherit"});
process.on("SIGINT",()=>child.kill("SIGINT"));
process.on("SIGTERM",()=>child.kill("SIGTERM"));
child.on("exit",(code)=>{process.exitCode=code||0;});
