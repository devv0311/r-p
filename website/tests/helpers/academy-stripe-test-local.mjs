// Test harness guard and Stripe CLI process helpers. Never imported by Next.
import assert from "node:assert/strict";
import {lstat,readFile} from "node:fs/promises";
import {spawn,spawnSync} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";

export const testKey=key=>typeof key==="string"&&/^(?:sk|rk)_test_[A-Za-z0-9_]{16,250}$/.test(key);
export const testWebhookKey=key=>typeof key==="string"&&/^whsec_[A-Za-z0-9_]{12,250}$/.test(key);
export async function readStripeTestCredential(path){
 let stat;try{stat=await lstat(path);}catch(e){if(e.code==="ENOENT")return null;throw e;}
 assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&(stat.mode&0o077)===0&&stat.size<=1024,"Stripe test credentials must be a private regular file");
 let parsed;try{parsed=JSON.parse(await readFile(path,"utf8"));}catch{throw Error("Invalid private Stripe test credential file");}
 assert.ok(parsed&&Object.keys(parsed).length===1&&testKey(parsed.apiKey),"Refusing missing or non-test Stripe key");
 return parsed.apiKey;
}
export const STRIPE_EVENTS=["checkout.session.completed","checkout.session.expired","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","payment_intent.succeeded","payment_intent.payment_failed","payment_intent.canceled","charge.refunded","charge.dispute.created","charge.dispute.updated","charge.dispute.closed","refund.created","refund.updated","refund.failed"];
export const stripeCliArgs=origin=>{
 assert.equal(origin,"http://127.0.0.1:3115");
 return ["listen","--color","off","--events",STRIPE_EVENTS.join(","),"--events-from","@self","--forward-to",origin+"/api/academy/commerce/stripe"];
};
export function stripeCliSigningSecret(output){
 const matches=[...String(output).matchAll(/Ready! (?:You are using Stripe API Version \[[-a-zA-Z0-9.]+\]\. )?Your webhook signing secret is ['"]?(whsec_[A-Za-z0-9_]{12,250})(?:['"]\s|\s+\(\^C|\r?\n)/g)].map(m=>m[1]);
 if(matches.length!==1||!testWebhookKey(matches[0]))return null;
 return matches[0];
}
export async function stopLocalTestProcess(child){
 if(child&&child.exitCode===null&&child.signalCode===null){child.kill("SIGTERM");await Promise.race([new Promise(r=>child.once("exit",r)),sleep(4000)]);}
}
export function stripeCliAvailable(){
 const result=spawnSync("stripe",["--version"],{stdio:"ignore",timeout:5000});
 return result.status===0;
}
export function stripeTestNetworkEnv(){
 const proxyEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(https?|all)_proxy$/i.test(name)));
 const noProxy=[process.env.NO_PROXY,process.env.no_proxy,"127.0.0.1","localhost"].filter(Boolean).join(",");
 return {...proxyEnv,NO_PROXY:noProxy,no_proxy:noProxy,NODE_USE_ENV_PROXY:process.env.NODE_USE_ENV_PROXY};
}
export async function startStripeCli({origin,apiKey,home}){
 assert.ok(testKey(apiKey),"Only a dedicated test secret key is permitted");
 assert.ok(typeof home==="string"&&home.includes("academy-stripe-test-"),"Dedicated temporary CLI home required");
 const env={
  ...stripeTestNetworkEnv(),
  PATH:process.env.PATH,
  XDG_CONFIG_HOME:home,
  TMPDIR:process.env.TMPDIR,
  STRIPE_NO_AUTO_UPDATE:"1",
  STRIPE_API_KEY:apiKey,
  STRIPE_DEVICE_NAME:"realty-academy-local-test",
 };
 // No inherited CLI credentials, production project, --live, public tunnel,
 // skip-verify, or secret command-line arguments. Never print raw CLI logs.
 const child=spawn("stripe",stripeCliArgs(origin),{cwd:home,env,stdio:["ignore","pipe","pipe"]});
 let output="",whsec=null,failure=false;
 child.once("error",()=>{failure=true});
 const consume=chunk=>{if(whsec)return;output=(output+chunk.toString()).slice(-8192);const found=stripeCliSigningSecret(output);if(found){whsec=found;output="";}};
 child.stdout.on("data",consume);child.stderr.on("data",consume);
 try{
  for(let i=0;i<60;i++){
   if(whsec)return {child,webhookSecret:whsec};
   if(failure||child.exitCode!==null)break;
   await sleep(500);
  }
  throw Error("Stripe CLI test listener was not ready. No secret or raw logs printed.");
 }catch(e){await stopLocalTestProcess(child);throw e;}
}
