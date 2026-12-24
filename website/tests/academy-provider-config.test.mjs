import {test} from "node:test";
import assert from "node:assert/strict";
import {academyProviderConfig} from "../src/lib/academy/provider-config.ts";

const base={ACADEMY_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_example"};
test("managed provider permits only a plain managed HTTPS origin and a publishable key",()=>{
  const valid={...base,ACADEMY_SUPABASE_URL:"https://academy-test.supabase.co/"};
  assert.deepEqual(academyProviderConfig(valid),{url:"https://academy-test.supabase.co",key:base.ACADEMY_SUPABASE_PUBLISHABLE_KEY,localTest:false});
  for(const url of [
    "https://academy-test.supabase.co.evil.invalid","https://academy-test.supabase.co@evil.invalid",
    "http://academy-test.supabase.co","https://academy-test.supabase.co:444","https://academy-test.supabase.co/rest/v1",
    "https://academy-test.supabase.co?x=1","https://academy-test.supabase.co#fragment","https://some-other.example"
  ])assert.equal(academyProviderConfig({...valid,ACADEMY_SUPABASE_URL:url}),null);
  for(const key of ["sb_secret_example","eyJfake.service.role","sb_publishable_","sb_publishable_example?x=1"])assert.equal(academyProviderConfig({...valid,ACADEMY_SUPABASE_PUBLISHABLE_KEY:key}),null);
});
test("loopback exception requires explicit development-only flag, valid port and no Vercel environment",()=>{
  const env={...base,ACADEMY_SUPABASE_LOCAL_TEST:"1",NODE_ENV:"development",ACADEMY_SUPABASE_URL:"http://127.0.0.1:54321"};
  assert.deepEqual(academyProviderConfig(env),{url:env.ACADEMY_SUPABASE_URL,key:base.ACADEMY_SUPABASE_PUBLISHABLE_KEY,localTest:true});
  for(const patch of [
    {NODE_ENV:"production"},{NODE_ENV:"test"},{NODE_ENV:undefined},{ACADEMY_SUPABASE_LOCAL_TEST:"0"},{VERCEL_ENV:"preview"},{VERCEL_ENV:"production"},
    {ACADEMY_SUPABASE_URL:"http://127.0.0.1:80"},{ACADEMY_SUPABASE_URL:"http://127.0.0.1:65536"},
    {ACADEMY_SUPABASE_URL:"http://127.1:54321"},{ACADEMY_SUPABASE_URL:"http://localhost:54321"},
    {ACADEMY_SUPABASE_URL:"http://127.0.0.1:54321/path"},{ACADEMY_SUPABASE_URL:"http://127.0.0.1:54321@evil.invalid"},
    {ACADEMY_SUPABASE_URL:"http://192.168.0.1:54321"},{ACADEMY_SUPABASE_PUBLISHABLE_KEY:"sb_secret_invalid"}
  ])assert.equal(academyProviderConfig({...env,...patch}),null);
});
