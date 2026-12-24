import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,copyFile,writeFile,readdir,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {spawnSync} from "node:child_process";
test("owner can archive only a stale native receipt without deleting any retained stack",async()=>{
 const root=await mkdtemp(join(tmpdir(),"academy-native-receipt-test-"));
 try{
  await mkdir(join(root,"scripts"));
  const script=join(root,"scripts","academy-real-test.sh"),receipt=join(root,".env.academy-local-test-receipt"),target=join(root,"r-p-real-supabase.absent");
  await copyFile(new URL("../scripts/academy-real-test.sh",import.meta.url),script);
  const run=()=>spawnSync("bash",[script,"--archive-stale-receipt"],{encoding:"utf8",timeout:5000});
  await writeFile(receipt,target+"\n",{mode:0o600});await mkdir(target);
  assert.equal(run().status,1);assert.equal(await readFile(receipt,"utf8"),target+"\n");
  await rm(target,{recursive:true});
  const result=run();assert.equal(result.status,0);assert.match(result.stdout,/No stack was stopped or deleted/);
  assert.ok(!(await readdir(root)).includes(".env.academy-local-test-receipt"));
  const archives=(await readdir(root)).filter(x=>x.startsWith(".env.academy-local-test-receipt.stale."));
  assert.equal(archives.length,1);assert.equal(await readFile(join(root,archives[0]),"utf8"),target+"\n");
 }finally{await rm(root,{recursive:true,force:true});}
});
