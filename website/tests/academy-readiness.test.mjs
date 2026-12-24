import {test} from "node:test";
import assert from "node:assert/strict";
import {readinessChecks} from "../src/lib/academy/readiness.ts";
const empty={overview_ready:false,module_count:0,lesson_count:0,empty_modules:0,incomplete_text:0,incomplete_video:0,incomplete_resource:0,unapproved_resources:0,missing_durations:0,active_prices:0};
test("readiness never approves an empty course or missing price",()=>{
 const checks=readinessChecks(empty);
 assert.equal(checks.find(c=>c.label==="Course overview").ready,false);
 assert.equal(checks.find(c=>c.label==="Curriculum").ready,false);
 assert.equal(checks.find(c=>c.label==="Price configuration").ready,false);
 assert.equal(readinessChecks({...empty,overview_ready:true,module_count:2,lesson_count:2,empty_modules:1}).find(c=>c.label==="Curriculum").ready,false);
});
test("readiness rejects malformed responses and flags real incomplete content",()=>{
 assert.equal(readinessChecks(null),null);
 assert.equal(readinessChecks({...empty,module_count:"3"}),null);
 assert.equal(readinessChecks({...empty,incomplete_text:-1}),null);
 const checks=readinessChecks({...empty,overview_ready:true,module_count:1,lesson_count:3,incomplete_text:1,incomplete_video:1,unapproved_resources:1,missing_durations:1,active_prices:1});
 for(const label of ["Text lessons","Video readiness","Resources","Lesson durations"])assert.equal(checks.find(c=>c.label===label).ready,false);
 assert.equal(checks.find(c=>c.label==="Price configuration").ready,true);
});
