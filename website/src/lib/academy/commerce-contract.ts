// Isolated synthetic provider contract. No production gateway is selected.
import {UUID} from "./input";
export const SANDBOX_PROVIDER="local-sandbox";
export type TestCommerceProvider="local-sandbox"|"stripe-test"|"razorpay-test";
export const stripeCheckoutPattern=/^cs_test_[A-Za-z0-9]{8,180}$/;
export const stripePaymentPattern=/^pi_[A-Za-z0-9]{8,180}$/;
export const stripeRefundPattern=/^re_[A-Za-z0-9]{8,180}$/;
export const razorpayCheckoutPattern=/^plink_[A-Za-z0-9]{8,120}$/;
export const razorpayPaymentPattern=/^pay_[A-Za-z0-9]{8,120}$/;
export const razorpayRefundPattern=/^rfnd_[A-Za-z0-9]{8,120}$/;
export const providerCheckoutId=(provider:TestCommerceProvider,value:string)=>(provider==="stripe-test"?stripeCheckoutPattern:provider==="razorpay-test"?razorpayCheckoutPattern:checkoutIdPattern).test(value);
export const checkoutIdPattern=/^sandbox_[a-zA-Z0-9_]{8,120}$/;
export const paymentIdPattern=/^sandboxpay_[a-zA-Z0-9_]{8,120}$/;
export const refundIdPattern=/^sandboxrefund_[a-zA-Z0-9_]{8,120}$/;
const currencies=["INR","AED","USD"];
const states=["pending","paid","failed","expired","disputed"];
const ledgerStates=[...states,"refunded","review"];
export type SandboxSnapshot={checkout_id:string;reference:string;test:true;amount_minor:number;currency:string;state:"pending"|"paid"|"failed"|"expired"|"disputed";payment_id:string|null;refunds:{id:string;amount_minor:number;state:"pending"|"succeeded"|"failed"}[]};
export type CommerceOrder={order_id:string;provider:TestCommerceProvider;created_at:string;checkout_id:string|null;state:string;currency:string;amount_minor:number;course_id:string;price_id:string;access_days:number|null;test:true};
export type PaymentRecord={id:string;state:string;currency:string;subtotal_minor:number;tax_minor:number;total_minor:number;created_at:string;paid_at:string|null;test:boolean;managed:boolean;course_id:string;title:string;access_days:number|null;refunded_minor:number};
export function obj(x:unknown):x is Record<string,unknown>{return typeof x==="object"&&x!==null&&!Array.isArray(x);}
const id=(x:unknown):x is string=>typeof x==="string"&&UUID.test(x);
const money=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=2000000000;
const positive=(x:unknown):x is number=>money(x)&&x>0;
const currency=(x:unknown):x is string=>typeof x==="string"&&currencies.includes(x);
const term=(x:unknown):x is number|null=>x===null||typeof x==="number"&&Number.isSafeInteger(x)&&x>=1&&x<=36500;
const date=(x:unknown):x is string=>typeof x==="string"&&x.length<=60&&Number.isFinite(Date.parse(x));
export function parseSandboxSnapshot(x:unknown):SandboxSnapshot|null{
 if(!obj(x)||typeof x.checkout_id!=="string"||!checkoutIdPattern.test(x.checkout_id)||!id(x.reference)||x.test!==true||!positive(x.amount_minor)||!currency(x.currency)||
 typeof x.state!=="string"||!states.includes(x.state)||!Array.isArray(x.refunds)||x.refunds.length>50)return null;
 const captured=x.state==="paid"||x.state==="disputed";
 if(captured?(typeof x.payment_id!=="string"||!paymentIdPattern.test(x.payment_id)):(x.payment_id!==null||x.refunds.length!==0))return null;
 const refs:SandboxSnapshot["refunds"]=[],seen=new Set<string>();
 for(const r of x.refunds){
   if(!obj(r)||typeof r.id!=="string"||!refundIdPattern.test(r.id)||seen.has(r.id)||!positive(r.amount_minor)||r.amount_minor>x.amount_minor||
     typeof r.state!=="string"||!["pending","succeeded","failed"].includes(r.state))return null;
   seen.add(r.id);refs.push({id:r.id,amount_minor:r.amount_minor,state:r.state as SandboxSnapshot["refunds"][number]["state"]});
 }
 return {checkout_id:x.checkout_id,reference:x.reference,test:true,amount_minor:x.amount_minor,currency:x.currency,state:x.state as SandboxSnapshot["state"],payment_id:x.payment_id as string|null,refunds:refs.sort((a,b)=>a.id.localeCompare(b.id))};
}
export function parseCommerceOrder(x:unknown):CommerceOrder|null{
 if(!obj(x)||(x.provider!=="local-sandbox"&&x.provider!=="stripe-test"&&x.provider!=="razorpay-test")||!date(x.created_at)||!id(x.order_id)||!id(x.course_id)||!id(x.price_id)||!positive(x.amount_minor)||!currency(x.currency)||!term(x.access_days)||x.test!==true||
 typeof x.state!=="string"||!ledgerStates.includes(x.state)||!(x.checkout_id===null||typeof x.checkout_id==="string"&&providerCheckoutId(x.provider,x.checkout_id)))return null;
 return {order_id:x.order_id,provider:x.provider,created_at:x.created_at,checkout_id:x.checkout_id,state:x.state,currency:x.currency,amount_minor:x.amount_minor,course_id:x.course_id,price_id:x.price_id,access_days:x.access_days,test:true};
}
export function parsePaymentRecords(x:unknown):PaymentRecord[]|null{
 if(!Array.isArray(x)||x.length>100)return null;
 const result:PaymentRecord[]=[];
 for(const r of x){
  if(!obj(r)||!id(r.id)||!id(r.course_id)||typeof r.title!=="string"||r.title.length>160||typeof r.state!=="string"||!ledgerStates.includes(r.state)||typeof r.currency!=="string"||!/^[A-Z]{3}$/.test(r.currency)||
  !positive(r.subtotal_minor)||!money(r.tax_minor)||!positive(r.total_minor)||r.total_minor!==r.subtotal_minor+r.tax_minor||!money(r.refunded_minor)||r.refunded_minor>r.total_minor||
  !date(r.created_at)||!(r.paid_at===null||date(r.paid_at))||!term(r.access_days)||typeof r.test!=="boolean"||typeof r.managed!=="boolean")return null;
  result.push({id:r.id,state:r.state,currency:r.currency,subtotal_minor:r.subtotal_minor,tax_minor:r.tax_minor,total_minor:r.total_minor,created_at:r.created_at,paid_at:r.paid_at,test:r.test,managed:r.managed,course_id:r.course_id,title:r.title,access_days:r.access_days,refunded_minor:r.refunded_minor});
 }
 return result;
}
export function loopbackOrigin(raw:unknown){
 if(typeof raw!=="string")return null;
 const m=/^http:\/\/127[.]0[.]0[.]1:([1-9]\d{3,4})$/.exec(raw);
 return m&&Number(m[1])>=1024&&Number(m[1])<=65535?raw:null;
}
export function safeSandboxCheckoutUrl(raw:unknown,origin:string,checkout:string){
 if(typeof raw!=="string"||raw.length>2048||!loopbackOrigin(origin)||!checkoutIdPattern.test(checkout))return null;
 try{const u=new URL(raw);return u.origin===origin&&u.pathname==="/pay/"+checkout&&!u.username&&!u.password&&!u.search&&!u.hash?u.toString():null;}catch{return null;}
}
export function parseSandboxEvent(x:unknown):{id:string;checkout_id:string;test:true}|null{
 if(!obj(x)||typeof x.id!=="string"||!/^sandboxevent_[A-Za-z0-9_]{8,120}$/.test(x.id)||typeof x.checkout_id!=="string"||!checkoutIdPattern.test(x.checkout_id)||x.test!==true)return null;
 return {id:x.id,checkout_id:x.checkout_id,test:true};
}
export function moneyLabel(amount:number,currencyCode:string){
 try{const formatter=new Intl.NumberFormat("en-IN",{style:"currency",currency:currencyCode});
  return formatter.format(amount/10**(formatter.resolvedOptions().maximumFractionDigits??2));
 }catch{return String(amount)+" minor units "+currencyCode;}
}
export const commerceState:Record<string,string>={pending:"Awaiting payment",paid:"Paid",failed:"Payment failed",expired:"Checkout expired",refunded:"Refunded",disputed:"Disputed — access paused",review:"Payment requires review"};
