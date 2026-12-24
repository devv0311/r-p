// Executed by an authorized local Playwright runner (not the application).
// The challenge and one-use synthetic sessions are never written to this file.
export async function runCommerceBrowser(page,token){
 const broker="http://127.0.0.1:3119",headers={Authorization:"Bearer "+token},browser=page.context().browser(),contexts=[],results=[];
 const root=await browser.newContext();contexts.push(root);
 let ok=false,claimed=false;
 const check=(c,msg)=>{if(!c)throw Error(msg);};
 const widths=[1200,390,320];
 async function context(role,f){
  const c=await browser.newContext({viewport:{width:390,height:844}});contexts.push(c);
  await c.route("**/*",route=>{const u=new URL(route.request().url());return ["http://127.0.0.1:3115","http://127.0.0.1:3116"].includes(u.origin)?route.continue():route.abort();});
  await c.addCookies(f.cookies[role]);return await c.newPage();
 }
 async function layout(p,screen){
  await p.locator("main").waitFor({state:"visible",timeout:15000});
  await p.locator("h1").first().waitFor({state:"visible",timeout:10000});
  for(const width of widths){
   await p.setViewportSize({width,height:844});
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const m=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth,main:document.querySelectorAll("main").length,h1:document.querySelectorAll("h1").length}));
   check(m.scroll<=width+1&&m.body<=width+1&&m.main===1&&m.h1===1,screen+" layout at "+width+"px: "+JSON.stringify(m));
   results.push({screen,width,overflow:false,main:m.main,h1:m.h1});
  }
 }
 async function go(p,url,heading){
  const r=await p.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
  check(r.status()===200,"HTTP "+r.status()+" for "+heading);
  check(await p.getByRole("heading",{name:heading}).isVisible(),"Missing heading: "+heading);
 }
 async function hosted(p,origin,path){
  await go(p,origin+path,"Review enrolment.");
  await p.setViewportSize({width:390,height:844});
  const pay=p.getByRole("button",{name:"Continue to test payment",exact:true});
  check(await pay.isEnabled(),"Checkout control disabled");
  await pay.focus();check(await pay.evaluate(e=>document.activeElement===e),"Checkout control keyboard focus missing");
  await Promise.all([p.waitForURL("http://127.0.0.1:3116/**",{waitUntil:"domcontentloaded",timeout:25000}),pay.press("Enter")]);
  await p.getByRole("heading",{name:"Complete test checkout."}).waitFor({timeout:15000});
  check(await p.getByRole("button",{name:"Simulate successful payment"}).isVisible(),"Hosted simulator missing");
  check(await p.locator('input[autocomplete=cc-number],input[name*=card_number]').count()===0,"Unexpected card-input field");
 }
 try{
  const x=await root.request.get(broker+"/fixture",{headers,timeout:10000});
  check(x.ok(),"Private fixture unavailable");claimed=true;
  const f=await x.json();check(f.origin==="http://127.0.0.1:3115","Unexpected preview origin");
  const buyer=await context("learner",f);
  await go(buyer,f.origin+f.paths.checkout,"Review enrolment.");await layout(buyer,"checkout review");
  await hosted(buyer,f.origin,f.paths.checkout);await layout(buyer,"hosted simulator");
  await buyer.setViewportSize({width:390,height:844});
  await Promise.all([buyer.waitForURL(u=>u.origin===f.origin&&u.pathname.startsWith("/academy/orders/"),{waitUntil:"domcontentloaded",timeout:25000}),buyer.getByRole("button",{name:"Return without payment",exact:true}).click()]);
  check(await buyer.getByRole("heading",{name:/Awaiting payment/}).isVisible(),"Unpaid order did not stay pending");
  check(await buyer.getByRole("link",{name:"Continue learning",exact:true}).count()===0,"Unpaid return granted access");
  await layout(buyer,"unpaid return");
  await hosted(buyer,f.origin,f.paths.successCheckout);
  await Promise.all([buyer.waitForURL(u=>u.origin===f.origin&&u.pathname.startsWith("/academy/orders/"),{waitUntil:"domcontentloaded",timeout:25000}),buyer.getByRole("button",{name:"Simulate successful payment",exact:true}).click()]);
  check(await buyer.getByRole("heading",{name:"Paid."}).isVisible(),"Actual simulator capture did not verify");
  check(await buyer.getByRole("link",{name:"Continue learning",exact:true}).isVisible(),"Verified browser capture did not grant learner access");
  await layout(buyer,"paid browser return");
  await go(buyer,f.origin+f.paths.orders,"Order history.");await layout(buyer,"order history");
  await go(buyer,f.origin+f.paths.receipt,"Paid.");await layout(buyer,"paid record");
  check(await buyer.getByRole("link",{name:"Continue learning",exact:true}).isVisible(),"Paid learner link missing");
  check(await buyer.getByText(/not a tax invoice/i).first().isVisible(),"Test record disclaimer missing");
  const staff=await context("staff",f);
  await go(staff,f.origin+f.paths.studio,"Reconciliation.");await layout(staff,"staff reconciliation");
  check(await staff.getByRole("button",{name:"Request test refund"}).count()===0,"Ordinary staff saw refund control");
  const owner=await context("owner",f);
  await go(owner,f.origin+f.paths.studio,"Reconciliation.");await layout(owner,"approver reconciliation");
  check(await owner.getByRole("button",{name:"Request test refund"}).first().isVisible(),"Independent refund control missing");
  check(await owner.getByRole("checkbox",{name:/Confirm remaining synthetic refund only/}).first().isVisible(),"Refund confirmation not labelled");
  ok=true;return {ok,metrics:results,journey:"Keyboard checkout; actual browser success and unpaid hosted returns; pending access denied; paid record; distinct staff/approver."};
 }catch(e){return {ok:false,error:String(e.message).replace(/sandbox_[a-z0-9]+/g,"sandbox_[test]").slice(0,500),completed:results};}
 finally{
  if(claimed)try{await root.request.post(broker+"/done",{headers,data:{ok},timeout:5000});}catch{}
  for(const c of contexts.reverse())await c.close().catch(()=>{});
 }
}
