import {test} from "node:test";import assert from "node:assert/strict";import {mkdtemp,writeFile,chmod,symlink,rm} from "node:fs/promises";import {join} from "node:path";import {tmpdir} from "node:os";import {isRazorpayTestKeyPair,readRazorpayTestCredential} from "./helpers/academy-razorpay-test-local.mjs";
test("Razorpay genuine acceptance accepts only private dedicated test key pair",async()=>{
 const good={keyId:"rzp_test_Example123456",secret:"synthetic_test_123456789"};
 assert.ok(isRazorpayTestKeyPair(good));assert.ok(!isRazorpayTestKeyPair({...good,keyId:"rzp_live_Example123456"}));assert.ok(!isRazorpayTestKeyPair({...good,secret:"short"}));assert.ok(!isRazorpayTestKeyPair({...good,extra:true}));
 const dir=await mkdtemp(join(tmpdir(),"academy-razorpay-key-test-")),file=join(dir,"credentials");
 try{assert.equal(await readRazorpayTestCredential(file),null);await writeFile(file,JSON.stringify(good),{mode:0o600});assert.deepEqual(await readRazorpayTestCredential(file),good);
 await chmod(file,0o644);await assert.rejects(readRazorpayTestCredential(file));await chmod(file,0o600);await symlink(file,join(dir,"link"));await assert.rejects(readRazorpayTestCredential(join(dir,"link")));
 await writeFile(file,JSON.stringify({...good,keyId:"rzp_live_Example123456"}));await assert.rejects(readRazorpayTestCredential(file));
 }finally{await rm(dir,{recursive:true,force:true});}
});
