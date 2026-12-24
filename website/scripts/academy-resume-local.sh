#!/usr/bin/env bash
# Owner Terminal only: resume the exact retained disposable real local stack.
# Never creates, stops, resets, or destroys another stack.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RECEIPT="$ROOT/.env.academy-local-test-receipt"
[ "$#" -eq 0 ] && [ -f "$RECEIPT" ] || { echo "Retained local Academy receipt required."; exit 1; }
WORK="$(cd "$(cat "$RECEIPT")" && pwd -P)"
case "$WORK" in */r-p-real-supabase.*) ;; *) echo "Invalid retained stack."; exit 1;; esac
PROJECT="$WORK/project"; CLI="$WORK/cli/node_modules/.bin/supabase"
[ -x "$CLI" ] && [ -f "$PROJECT/supabase/config.jsonc" ] || { echo "Incomplete retained stack."; exit 1; }
node -e 'const c=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8"));if(c.project_id!=="realty-academy-local-test"||c.auth.enable_signup!==false||c.storage.enabled!==true)process.exit(1)' "$PROJECT/supabase/config.jsonc"
export SUPABASE_HOME="$HOME/.supabase" SUPABASE_EXPERIMENTAL_STACK=1 SUPABASE_TELEMETRY_DISABLED=1
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_STACK SUPABASE_ENV
echo "Resuming the retained isolated native stack with Storage, without reset."
"$CLI" stack start --workdir "$PROJECT" --runtime native --eager --exclude realtime,functions,studio,analytics,pooler >"$WORK/resume.log" 2>&1 || { echo "Local resume failed. Existing receipt and project retained. Do not share raw logs."; exit 1; }
"$CLI" status --workdir "$PROJECT" --env --output-format text >"$WORK/status.env.resume" 2>"$WORK/resume-status.log"
grep -q '^DB_URL=' "$WORK/status.env.resume" && grep -q '^API_URL=' "$WORK/status.env.resume" || { echo "Local status unavailable."; exit 1; }
mv "$WORK/status.env.resume" "$WORK/status.env"
cd "$ROOT"
ACADEMY_REAL_BROWSER_TEST=1 node --input-type=module <<'JS'
import assert from "node:assert/strict";import {readFile} from "node:fs/promises";import {join} from "node:path";import {loadAcademyLocalStack,checked} from "./tests/helpers/academy-local-stack.mjs";
const s=await loadAcademyLocalStack(),f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8")),d=s.db();await d.connect();
try{assert.equal((await d.query("select count(*)::int as n from auth.users where id=$1 and email=$2",[f.staffId,f.staffEmail])).rows[0].n,1);assert.ok(checked(await s.service.storage.listBuckets(),"local Storage").some(b=>b.id==="academy-resources"&&!b.public));console.log("Retained synthetic identities and genuine private Storage are healthy.");}finally{await d.end();}
JS
echo "Retained isolated stack is running. No production changes."
