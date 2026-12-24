import {test} from "node:test";
import assert from "node:assert/strict";
import {safeDestination,cleanEmail,boundedString,UUID} from "../src/lib/academy/input.ts";
test("redirect destinations are allowlisted, including protocol-relative and encoded attempts",()=>{
  assert.equal(safeDestination("/academy/admin"),"/academy/admin");
  const course="/academy/learn/10000000-0000-4000-8000-000000000001";
  const lesson=course+"/30000000-0000-4000-8000-000000000001";
  assert.equal(safeDestination(course),course);
  assert.equal(safeDestination(lesson),lesson);
  for (const path of [course+"/",course+"?next=https://example.invalid",lesson+"/extra",course+"%2f..",course+"/../admin"]) {
    assert.equal(safeDestination(path),"/academy/learn");
  }
  for (const value of [
    null,["/academy/admin"],"https://example.invalid","//example.invalid",
    "/academy/admin?next=https://example.invalid","%2F%2Fexample.invalid",
    "/academy/learn/anything","/academy/admin/"
  ]) assert.equal(safeDestination(value),"/academy/learn");
});
test("email, draft text and identifiers are validated",()=>{
  assert.equal(cleanEmail(" learner@example.invalid "), "learner@example.invalid");
  for(const value of [null, "", "not email", "one@two", "a\n@b.com", "x".repeat(255)+"@b.com"]) assert.equal(cleanEmail(value),null);
  assert.equal(boundedString("  Title  ",160,true),"Title");
  assert.equal(boundedString(" ",160,true),null);
  assert.equal(boundedString("x".repeat(161),160,true),null);
  assert.equal(boundedString("",500),"");
  assert.equal(UUID.test("10000000-0000-4000-8000-000000000001"),true);
  assert.equal(UUID.test("not-a-uuid"),false);
});
