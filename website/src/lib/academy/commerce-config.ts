// Pure config guard: test adapters are exclusively isolated local development.
import {academyProviderConfig} from "./provider-config";
import {loopbackOrigin,SANDBOX_PROVIDER,type TestCommerceProvider} from "./commerce-contract";
export function sandboxCommerceConfig(env:Record<string,string|undefined>){
 const auth=academyProviderConfig(env),origin=loopbackOrigin(env.ACADEMY_COMMERCE_ORIGIN),provider=env.ACADEMY_COMMERCE_PROVIDER as TestCommerceProvider|undefined;
 const capability=env.ACADEMY_COMMERCE_CAPABILITY,webhook=env.ACADEMY_COMMERCE_WEBHOOK_SECRET,secret=env.ACADEMY_COMMERCE_API_SECRET;
 if(env.NODE_ENV!=="development"||env.VERCEL_ENV||env.ACADEMY_ENABLED!=="1"||env.ACADEMY_AUTH_ENABLED!=="1"||env.ACADEMY_COMMERCE_ENABLED!=="1"||
 !auth?.localTest||!origin||origin===auth.url||!capability||!/^[a-f0-9]{64}$/.test(capability)||!webhook||!secret||!provider)return null;
 if(provider===SANDBOX_PROVIDER){
  const gateway=loopbackOrigin(env.ACADEMY_COMMERCE_API_ORIGIN);
  if(!gateway||origin===gateway||gateway===auth.url||![webhook,secret].every(v=>/^[a-f0-9]{64}$/.test(v))||new Set([capability,webhook,secret]).size!==3)return null;
  return {auth,origin,gateway,capability,webhook,secret,provider};
 }
 if(provider==="stripe-test"&&env.ACADEMY_STRIPE_TEST_ENABLED==="1"&&/^(?:sk|rk)_test_[A-Za-z0-9_]{16,250}$/.test(secret)&&/^whsec_[A-Za-z0-9_]{12,250}$/.test(webhook)&&!env.ACADEMY_COMMERCE_API_ORIGIN)
  return {auth,origin,gateway:"https://api.stripe.com",capability,webhook,secret,provider};
 const keyId=env.ACADEMY_RAZORPAY_KEY_ID;
 if(provider==="razorpay-test"&&env.ACADEMY_RAZORPAY_TEST_ENABLED==="1"&&keyId&&/^rzp_test_[A-Za-z0-9]{8,120}$/.test(keyId)&&/^[A-Za-z0-9_-]{16,250}$/.test(secret)&&/^[a-f0-9]{64}$/.test(webhook)&&webhook!==secret&&webhook!==capability&&!env.ACADEMY_COMMERCE_API_ORIGIN)
  return {auth,origin,gateway:"https://api.razorpay.com",capability,webhook,secret,keyId,provider};
 return null;
}

// Only the Stripe callback can use this configuration. Checkout and refund
// requests continue to use sandboxCommerceConfig and its loopback checks.
export function stripePreviewWebhookConfig(
 env: Record<string, string | undefined>,
 requestUrl: string,
) {
 if (env.NODE_ENV !== "production" || env.VERCEL !== "1" ||
     env.VERCEL_ENV !== "preview" || env.VERCEL_TARGET_ENV !== "preview" ||
     env.ACADEMY_ENABLED !== "1" || env.ACADEMY_STRIPE_PREVIEW_WEBHOOK_ENABLED !== "1") return null;

 const host = env.VERCEL_BRANCH_URL;
 const origin = env.ACADEMY_STRIPE_PREVIEW_ORIGIN;
 if (!host || !/^[a-z0-9][a-z0-9-]{0,62}\.vercel\.app$/.test(host) ||
     !env.VERCEL_PROJECT_PRODUCTION_URL || host === env.VERCEL_PROJECT_PRODUCTION_URL ||
     origin !== "https://" + host || requestUrl !== origin + "/api/academy/commerce/stripe") return null;

 const auth = academyProviderConfig({
  ACADEMY_SUPABASE_URL: env.ACADEMY_STRIPE_PREVIEW_SUPABASE_URL,
  ACADEMY_SUPABASE_PUBLISHABLE_KEY: env.ACADEMY_STRIPE_PREVIEW_SUPABASE_KEY,
 });
 const capability = env.ACADEMY_STRIPE_PREVIEW_CAPABILITY;
 const secret = env.ACADEMY_STRIPE_PREVIEW_API_KEY;
 const webhook = env.ACADEMY_STRIPE_PREVIEW_SIGNING_SECRET;
 if (!auth || auth.localTest || auth.url === env.ACADEMY_SUPABASE_URL?.trim().replace(/\/$/, "") ||
     !capability || !/^[a-f0-9]{64}$/.test(capability) ||
     !secret || !/^rk_test_[A-Za-z0-9_]{16,250}$/.test(secret) ||
     !webhook || !/^whsec_[A-Za-z0-9_]{12,250}$/.test(webhook)) return null;

 return {auth, origin, gateway: "https://api.stripe.com", capability, secret, webhook, provider: "stripe-test" as const};
}
