import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {splitSqlStatements} from "./helpers/sql-statements.mjs";
test("local migration splitter preserves quoted Postgres function bodies",async()=>{
 const sql=await readFile(new URL("../supabase/migrations/202612060004_academy_draft_readiness.sql",import.meta.url),"utf8");
 const statements=splitSqlStatements(sql);
 assert.equal(statements.length,5);
 assert.match(statements[0],/begin$/);
 assert.match(statements[1],/return jsonb_build_object/);
 assert.match(statements.at(-1),/^commit$/);
 assert.deepEqual(splitSqlStatements("begin; select 'a;b'; do $$ begin perform 1; end $$; commit;"),["begin","select 'a;b'","do $$ begin perform 1; end $$","commit"]);
 assert.throws(()=>splitSqlStatements("select 'unterminated"));
});
