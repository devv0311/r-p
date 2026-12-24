import {createHmac,timingSafeEqual,createHash} from "node:crypto";
// Local sandbox-specific signature, not a claim about Stripe/Razorpay/etc.
export function verifySandboxSignature(raw:Uint8Array,header:string|null,secret:string,now:number){
 if(!header||!secret||header.length>256||!Number.isSafeInteger(now))return false;
 const m=/^t=(\d{1,12}),v1=([a-f0-9]{64})$/.exec(header);
 if(!m||Math.abs(now-Number(m[1]))>300)return false;
 const expected=createHmac("sha256",secret).update(m[1]+".").update(raw).digest();
 return timingSafeEqual(expected,Buffer.from(m[2],"hex"));
}
export function sha256Hex(value:Uint8Array|string){return createHash("sha256").update(value).digest("hex");}
export function verifyStripeTestSignature(raw:Uint8Array,header:string|null,secret:string,now:number){
 if(!header||header.length>2048||!/^whsec_[A-Za-z0-9_]{12,250}$/.test(secret)||!Number.isSafeInteger(now))return false;
 const fields=header.split(",").map(s=>s.trim()),ts=fields.filter(s=>s.startsWith("t="));
 if(ts.length!==1||!/^t=\d{1,12}$/.test(ts[0])||Math.abs(now-Number(ts[0].slice(2)))>300)return false;
 const digest=createHmac("sha256",secret).update(ts[0].slice(2)+".").update(raw).digest();
 return fields.filter(s=>/^v1=[a-f0-9]{64}$/.test(s)).some(s=>timingSafeEqual(digest,Buffer.from(s.slice(3),"hex")));
}

// Razorpay signs the exact raw body (not its delivery-id header).
export function verifyRazorpayTestSignature(raw:Uint8Array,header:string|null,secret:string){
 if(!header||!/^[a-f0-9]{64}$/.test(header)||!/^[a-f0-9]{64}$/.test(secret))return false;
 const digest=createHmac("sha256",secret).update(raw).digest();
 return timingSafeEqual(digest,Buffer.from(header,"hex"));
}
