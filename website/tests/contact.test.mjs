import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateContactRequest } from '../src/lib/contact-validation.ts';
const req=(body,headers={'Content-Type':'application/json'})=>new Request('http://localhost/api/contact',{method:'POST',headers,body});
test('contact accepts only validated text fields',async()=>{
  const valid=await validateContactRequest(req(JSON.stringify({name:' Test ',email:'dev@example.test',message:' Hello '})));
  assert.equal(valid.kind,'accepted');assert.equal(valid.data.name,'Test');assert.equal(valid.data.company,'');
});
test('contact malformed shapes, oversized data and spoofed fields fail closed',async()=>{
  for(const body of ['null','[]','[1]','false','{','"text"']) assert.equal((await validateContactRequest(req(body))).status,400);
  assert.equal((await validateContactRequest(req(JSON.stringify({name:{nested:true},email:'x',message:3})))).status,422);
  assert.equal((await validateContactRequest(req(JSON.stringify({name:'x',email:'a@b.test',message:'x'.repeat(4100)})))).status,422);
  assert.equal((await validateContactRequest(req('x'.repeat(17000)))).status,413);
  assert.equal((await validateContactRequest(req('{}',{'Content-Type':'text/plain'}))).status,415);
  assert.equal((await validateContactRequest(req('{}',{'Content-Type':'application/json','Content-Length':'99999'}))).status,413);
  assert.equal((await validateContactRequest(req(JSON.stringify({company_url:'bot'})))).kind,'honeypot');
});
