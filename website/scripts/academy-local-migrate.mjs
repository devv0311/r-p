// Fallback for an already-running owner-approved disposable Supabase stack.
// Uses ordinary local PostgreSQL connections, not CLI global state. Never hosted.
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {loadAcademyLocalStack} from "../tests/helpers/academy-local-stack.mjs";
import {splitSqlStatements} from "../tests/helpers/sql-statements.mjs";
const stack=await loadAcademyLocalStack();
const dir=join(stack.website,"supabase/migrations"),target=join(stack.directory,"project/supabase/migrations");
const files=(await readdir(dir)).filter(x=>/^\d{12}_[a-z0-9_]+\.sql$/.test(x)).sort();
const db=stack.db();await db.connect();
try{
  // Check a previously generated test-only identity to pair the receipt with this database.
  const fixture=JSON.parse(await readFile(join(stack.directory,"browser-fixture.json"),"utf8"));
  assert.ok(/^academy-browser-learner-[0-9a-f]{8}@example[.]invalid$/.test(fixture.learnerEmail));
  const paired=await db.query("select count(*)::int as count from auth.users where id=$1 and email=$2",[fixture.learnerId,fixture.learnerEmail]);
  assert.equal(paired.rows[0].count,1,"Cannot identify the disposable Academy test database");
  const versions=(await db.query("select version,name from supabase_migrations.schema_migrations order by version")).rows;
  const known=new Set(files.map(f=>f.slice(0,12)));
  assert.ok(versions.every(v=>known.has(v.version)),"Unexpected migration history; refusing changes");
  for(const file of files){
    const version=file.slice(0,12),name=file.slice(13,-4);
    const sql=await readFile(join(dir,file),"utf8");
    let copy;
    try{copy=await readFile(join(target,file),"utf8");}catch(error){if(error.code!=="ENOENT")throw error;}
    if(copy===undefined)await writeFile(join(target,file),sql,{mode:0o600,flag:"wx"});
    else assert.equal(copy,sql,"Existing isolated migration file differs");
    if(versions.some(v=>v.version===version))continue;
    const statements=splitSqlStatements(sql);
    assert.match(statements[0],/\bbegin\s*$/i);
    assert.match(statements.at(-1),/^commit$/i);
    await db.query("begin");
    try{
      await db.query("select pg_advisory_xact_lock(782090781)");
      const exists=await db.query("select 1 from supabase_migrations.schema_migrations where version=$1",[version]);
      if(exists.rowCount){await db.query("rollback");continue;}
      for(const statement of statements.slice(1,-1))await db.query(statement);
      await db.query("insert into supabase_migrations.schema_migrations(version,statements,name) values($1,$2,$3)",[version,statements,name]);
      await db.query("commit");
      console.log("Applied genuine local migration "+version+" "+name);
    }catch(error){await db.query("rollback").catch(()=>{});console.error("Local migration failed ("+String(error.code||"error")+")");throw error;}
  }
  // PostgREST listens for this schema-cache notification.
  await db.query("notify pgrst, 'reload schema'");
  console.log("Isolated migration history is up to date.");
}finally{await db.end();}
