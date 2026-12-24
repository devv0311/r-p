#!/usr/bin/env bash
# Owner-run local-only restart of the exact existing disposable test stack.
# Never creates a hosted project, resets a database, or destroys a stack.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RECEIPT="$ROOT/.env.academy-local-test-receipt"
[ "$#" -eq 0 ] || { echo "Usage: npm run test:academy:storage:enable"; exit 2; }
[ -f "$RECEIPT" ] || { echo "No retained Academy local stack found."; exit 1; }
WORK="$(cd "$(cat "$RECEIPT")" && pwd -P)"
case "$WORK" in */r-p-real-supabase.*) ;; *) echo "Invalid retained local stack; refusing changes."; exit 1;; esac
PROJECT="$WORK/project"
CONFIG="$PROJECT/supabase/config.jsonc"
CLI="$WORK/cli/node_modules/.bin/supabase"
[ -f "$CONFIG" ] && [ -x "$CLI" ] || { echo "Incomplete retained stack."; exit 1; }
export SUPABASE_HOME="$HOME/.supabase"
export SUPABASE_EXPERIMENTAL_STACK=1
export SUPABASE_TELEMETRY_DISABLED=1
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_STACK SUPABASE_ENV
cd "$ROOT"
# Use genuine DB and fixture identity to ensure this is the prior synthetic project.
ACADEMY_REAL_BROWSER_TEST=1 node --input-type=module <<'JS'
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {loadAcademyLocalStack} from "./tests/helpers/academy-local-stack.mjs";
const s=await loadAcademyLocalStack(),db=s.db();await db.connect();
try{
 const f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
 assert.match(f.staffEmail,/^academy-browser-staff-[0-9a-f]{8}@example[.]invalid$/);
 assert.equal((await db.query("select count(*)::int as n from auth.users where id=$1 and email=$2",[f.staffId,f.staffEmail])).rows[0].n,1);
 const state=(await db.query("select video_enabled,resource_enabled,allow_live_video,capability_hash is null as no_capability,(select enabled from academy_private.release_control) as release_enabled,(select enabled from academy_private.checkout_control) as checkout_enabled from academy_private.media_ingest_control")).rows[0];
 assert.deepEqual(state,{video_enabled:false,resource_enabled:false,allow_live_video:false,no_capability:true,release_enabled:false,checkout_enabled:false});
 console.log("Confirmed the existing isolated test DB, synthetic staff identity and disabled business gates.");
}finally{await db.end();}
JS
# Do not restart if genuine storage is already available.
if ACADEMY_REAL_BROWSER_TEST=1 node --input-type=module <<'JS'
import {loadAcademyLocalStack} from "./tests/helpers/academy-local-stack.mjs";
const s=await loadAcademyLocalStack();const r=await s.service.storage.listBuckets();process.exit(r.error?1:0);
JS
then
  echo "Storage is already available; no restart needed."
  npm run test:academy:storage:real
  exit
fi
BACKUP="$WORK/config.before-storage.$(date +%s).jsonc"
cp "$CONFIG" "$BACKUP"
echo "Stopping only the retained local test stack; no destroy/reset."
if ! "$CLI" stack stop --workdir "$PROJECT" >"$WORK/storage-stop.log" 2>&1; then
  echo "Local stop failed before any config change. Existing receipt retained."
  exit 1
fi
node -e 'const fs=require("node:fs");const p=process.argv[1];const c=JSON.parse(fs.readFileSync(p,"utf8"));if(c.project_id!=="realty-academy-local-test"||c.auth.enable_signup!==false)throw Error("Unexpected project");c.storage={enabled:true,file_size_limit:"25MiB"};fs.writeFileSync(p,JSON.stringify(c,null,2));' "$CONFIG"
restore() {
  echo "Storage restart did not complete. Attempting to restore the original local composition."
  cp "$BACKUP" "$CONFIG"
  "$CLI" stack stop --workdir "$PROJECT" >"$WORK/storage-restore-stop.log" 2>&1 || true
  "$CLI" stack start --workdir "$PROJECT" --runtime native --eager --exclude realtime,storage,functions,studio,analytics,pooler >"$WORK/storage-restore-start.log" 2>&1 || {
    echo "Original composition could not be restored automatically; original config and receipt retained. Do not share raw logs."; return 1;
  }
  "$CLI" status --workdir "$PROJECT" --env --output-format text >"$WORK/status.env.restored" 2>"$WORK/storage-restore-status.log" || return 1
  grep -q '^DB_URL=' "$WORK/status.env.restored" && grep -q '^API_URL=' "$WORK/status.env.restored" || return 1
  mv "$WORK/status.env.restored" "$WORK/status.env"
  echo "Original local composition restored."
}
echo "Starting the same local database, now with genuine Storage enabled."
if ! "$CLI" stack start --workdir "$PROJECT" --runtime native --eager --exclude realtime,functions,studio,analytics,pooler >"$WORK/storage-start.log" 2>&1; then
  restore || true
  exit 1
fi
if ! "$CLI" status --workdir "$PROJECT" --env --output-format text >"$WORK/status.env.storage" 2>"$WORK/storage-status.log" ||
   ! grep -q '^DB_URL=' "$WORK/status.env.storage" || ! grep -q '^API_URL=' "$WORK/status.env.storage"; then
  restore || true
  exit 1
fi
mv "$WORK/status.env.storage" "$WORK/status.env"
# Validate old data still present; all migrations were preserved. This helper
# refuses altered migration sources or an unidentified DB.
npm run test:academy:migrate:local
npm run test:academy:storage:real
echo "Genuine Storage test passed; the same isolated stack remains running."
