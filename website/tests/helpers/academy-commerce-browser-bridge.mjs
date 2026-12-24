// Opt-in, short-lived handoff to an isolated browser test context. Only
// synthetic local Auth sessions from the acceptance harness are transferable.
// No app route, provider key, service role, real user or public listener.
import http from "node:http";
import assert from "node:assert/strict";
import {timingSafeEqual} from "node:crypto";
export async function waitForCommerceBrowser({origin,paths,cookies,successMessage="PASS focused desktop/mobile browser commerce acceptance."}){
 const token=process.env.ACADEMY_COMMERCE_BROWSER_TOKEN;
 assert.equal(process.env.ACADEMY_REAL_BROWSER_TEST,"1");
 assert.equal(process.env.ACADEMY_COMMERCE_BROWSER_TEST,"1");
 assert.equal(origin,"http://127.0.0.1:3115");
 assert.match(token??"",/^[a-f0-9]{64}$/);
 const port=3119;
 let claimed=false,finish;
 const completed=new Promise(resolve=>{finish=resolve;});
 const server=http.createServer(async(req,res)=>{
  const supplied=String(req.headers.authorization??""),expected="Bearer "+token;
  const reply=(status,data=null)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"});res.end(data?JSON.stringify(data):"");};
  try{
   if(req.headers.host!=="127.0.0.1:"+port||supplied.length!==expected.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return reply(404);
   if(req.method==="GET"&&req.url==="/fixture"&&!claimed){claimed=true;return reply(200,{origin,paths,cookies});}
   if(req.method==="POST"&&req.url==="/done"&&claimed){
    let raw="";for await(const part of req){raw+=part.toString();if(raw.length>4096)return reply(413);}
    const data=JSON.parse(raw);if(typeof data.ok!=="boolean")return reply(400);
    reply(204);finish(data.ok);return;
   }
   return reply(404);
  }catch{return reply(400);}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});
 console.log("Browser acceptance fixture available on private loopback for up to 150 seconds.");
 const timer=setTimeout(()=>finish(false),150000);
 try{assert.equal(await completed,true,"Focused commerce browser acceptance did not pass");console.log(successMessage);}
 finally{clearTimeout(timer);server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
