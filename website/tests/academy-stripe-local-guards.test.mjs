import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,symlink,rm,chmod} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {testKey,testWebhookKey,stripeCliArgs,stripeCliSigningSecret,readStripeTestCredential} from "./helpers/academy-stripe-test-local.mjs";
test("Stripe external qualification uses test-only credentials and local callback",async()=>{
 const key="sk_test_"+"x".repeat(32),signing="whsec_"+"y".repeat(32);
 assert.ok(testKey(key));assert.ok(testKey("rk_test_"+"z".repeat(32)));assert.ok(!testKey("sk_live_"+"x".repeat(32)));
 assert.ok(!testKey("pk_test_"+"x".repeat(32)));assert.ok(testWebhookKey(signing));assert.ok(!testKey(signing));
 assert.equal(stripeCliSigningSecret("Ready! Your webhook signing secret is '"+signing+"' (^C to quit)"),signing);
 assert.equal(stripeCliSigningSecret("Ready! You are using Stripe API Version [2026-11-18.endive]. Your webhook signing secret is "+signing+" (^C to quit)"),signing);
 assert.equal(stripeCliSigningSecret(signing),null);assert.equal(stripeCliSigningSecret("Ready! Your webhook signing secret is "+signing.slice(0,20)),null);assert.equal(stripeCliSigningSecret("Ready! Your webhook signing secret is "+signing+" (^C to quit)\nReady! Your webhook signing secret is "+signing+" (^C to quit)"),null);
 const args=stripeCliArgs("http://127.0.0.1:3115");assert.ok(args.includes("http://127.0.0.1:3115/api/academy/commerce/stripe")&&args.includes("@self")&&!args.includes("--live")&&!args.includes("--skip-verify"));
 assert.throws(()=>stripeCliArgs("https://example.invalid"));
 const dir=await mkdtemp(join(tmpdir(),"academy-stripe-test-")),file=join(dir,"credential");
 try{
  assert.equal(await readStripeTestCredential(file),null);
  await writeFile(file,JSON.stringify({apiKey:key}),{mode:0o600});assert.equal(await readStripeTestCredential(file),key);
  await chmod(file,0o644);await assert.rejects(readStripeTestCredential(file));await chmod(file,0o600);
  const link=join(dir,"link");await symlink(file,link);await assert.rejects(readStripeTestCredential(link));
  await writeFile(file,JSON.stringify({apiKey:"sk_live_"+"x".repeat(32)}));await assert.rejects(readStripeTestCredential(file));
 }finally{await rm(dir,{recursive:true,force:true});}
});
