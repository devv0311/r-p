import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,verify} from "node:crypto";
import {muxPlaybackUrl,safeResourceSignedUrl,VIDEO_TOKEN_TTL,RESOURCE_TOKEN_TTL} from "../src/lib/academy/media-signing.ts";
test("Mux candidate signs fixed-origin short-lived playback-only JWT",()=>{
 const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
 const pem=Buffer.from(privateKey.export({type:"pkcs8",format:"pem"})).toString("base64");
 const now=1800000000,playbackId="syntheticPlayback123",kid="syntheticKeyId123";
 const signed=muxPlaybackUrl(playbackId,kid,pem,now);
 assert.ok(signed);
 const u=new URL(signed.url);
 assert.equal(u.origin,"https://stream.mux.com");
 assert.equal(u.pathname,"/"+playbackId+".m3u8");
 const [a,b,c]=u.searchParams.get("token").split(".");
 assert.equal(verify("RSA-SHA256",Buffer.from(a+"."+b),publicKey,Buffer.from(c,"base64url")),true);
 assert.deepEqual(JSON.parse(Buffer.from(a,"base64url")),{alg:"RS256",typ:"JWT",kid});
 assert.deepEqual(JSON.parse(Buffer.from(b,"base64url")),{sub:playbackId,aud:"v",exp:now+VIDEO_TOKEN_TTL,kid});
 assert.equal(signed.expiresAt,now+600);
 for(const [p,k,v] of [["../evil",kid,pem],[playbackId,"a",pem],[playbackId,kid,"wrong"],[playbackId,kid,"x".repeat(17000)]])assert.equal(muxPlaybackUrl(p,k,v,now),null);
});
test("resource redirect validates exact provider, private path and download token",()=>{
 const key="10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000003.pdf";
 const origin="https://academy-test.supabase.co",path="/storage/v1/object/sign/academy-resources/"+key;
 const url=origin+path+"?token=example&download=";
 assert.equal(safeResourceSignedUrl(url,origin,key),url);
 for(const wrong of [origin+path+"?token=example",origin+path+"?download=",origin+path+"?token=example&download=&extra=1","https://other.example"+path+"?token=x&download=",origin+"/storage/v1/object/public/academy-resources/"+key+"?token=x&download=",origin+path.replace(".pdf",".txt")+"?token=x&download="])assert.equal(safeResourceSignedUrl(wrong,origin,key),null);
 assert.equal(RESOURCE_TOKEN_TTL,120);
});
