// Read only the isolated owner-provisioned Razorpay test-key pair.
import assert from "node:assert/strict";
import {lstat,readFile} from "node:fs/promises";
export function isRazorpayTestKeyPair(value){
 return !!value&&typeof value==="object"&&Object.keys(value).length===2&&typeof value.keyId==="string"&&/^rzp_test_[A-Za-z0-9]{8,120}$/.test(value.keyId)&&typeof value.secret==="string"&&/^[A-Za-z0-9_-]{16,250}$/.test(value.secret);
}
export async function readRazorpayTestCredential(path){
 let stat;try{stat=await lstat(path);}catch(e){if(e.code==="ENOENT")return null;throw e;}
 assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&(stat.mode&0o077)===0&&stat.size<=1024,"Razorpay test credential must be a private regular file");
 let value;try{value=JSON.parse(await readFile(path,"utf8"));}catch{throw Error("Invalid private Razorpay credential file");}
 assert.ok(isRazorpayTestKeyPair(value),"Refusing non-test Razorpay credentials");return value;
}
