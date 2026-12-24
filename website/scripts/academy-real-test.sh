#!/usr/bin/env bash
# Run only from the Mac/local developer terminal: isolated, genuine local Supabase.
# No hosted project, external account, charge, or production migration.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RECEIPT="$ROOT/.env.academy-local-test-receipt"
if [ "${1-}" = "--archive-stale-receipt" ]; then
  [ "$#" = 1 ] && [ -f "$RECEIPT" ] && [ ! -L "$RECEIPT" ] || { echo "A regular stale Academy receipt is required."; exit 2; }
  WORK="$(cat "$RECEIPT")"
  case "$WORK" in /*/r-p-real-supabase.*) ;; *) echo "Invalid local test receipt; no changes made."; exit 1;; esac
  [ ! -e "$WORK" ] && [ ! -L "$WORK" ] || { echo "Retained directory still exists; refusing to archive its active receipt."; exit 1; }
  # Preserve the old private receipt rather than deleting or resetting a stack.
  ARCHIVE="$(mktemp "$ROOT/.env.academy-local-test-receipt.stale.XXXXXX")"
  mv -- "$RECEIPT" "$ARCHIVE"
  echo "Unavailable-directory receipt archived privately. No stack was stopped or deleted."
  exit 0
fi
if [ "${1-}" = "--stop" ]; then
  [ "$#" = 1 ] || { echo "Usage: $0 --stop"; exit 2; }
  [ -f "$RECEIPT" ] || { echo "No kept-running Academy test stack receipt."; exit 0; }
  WORK="$(cat "$RECEIPT")"
  case "$WORK" in */r-p-real-supabase.*) ;; *) echo "Invalid local test receipt; refusing to stop anything."; exit 1;; esac
  PROJECT="$WORK/project"
  CLI="$WORK/cli/node_modules/.bin/supabase"
  [ -x "$CLI" ] && [ -f "$PROJECT/supabase/config.jsonc" ] || { echo "Incomplete local test receipt; no changes made."; exit 1; }
  node -e 'const fs=require("node:fs");const p=process.argv[1];if(JSON.parse(fs.readFileSync(p,"utf8")).project_id!=="realty-academy-local-test")process.exit(1)' "$PROJECT/supabase/config.jsonc"
  # Native owner's child process resolves the normal per-user CLI state root.
  # This command is intentionally run by the owner in their terminal.
  export SUPABASE_HOME="$HOME/.supabase"
  unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_STACK SUPABASE_ENV || true
  "$CLI" stack stop --workdir "$PROJECT" >"$WORK/stop.log" 2>&1
  rm -- "$RECEIPT"
  echo "Stopped the kept-running Academy test stack."
  exit 0
fi
KEEP=0
WITH_STORAGE=0
RESUME=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --keep-running) KEEP=1; shift ;;
    --with-storage) WITH_STORAGE=1; shift ;;
    --resume) [ "$#" -ge 2 ] || { echo "--resume requires the prior temporary directory."; exit 2; }; RESUME="$2"; shift 2 ;;
    *) echo "Usage: $0 [--keep-running] [--with-storage] [--resume <previous-test-dir>] | --stop | --archive-stale-receipt"; exit 2 ;;
  esac
done
if [ -e "$RECEIPT" ]; then
  echo "A kept-running local test receipt exists. Use it for troubleshooting or run $0 --stop. Only if its directory no longer exists, use --archive-stale-receipt."
  exit 1
fi
# Use the normal CLI state root, because its native owner process also resolves
# this root. A unique temporary project gives this stack its own identity.
export SUPABASE_HOME="$HOME/.supabase"
export SUPABASE_EXPERIMENTAL_STACK=1
export SUPABASE_TELEMETRY_DISABLED=1
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_STACK SUPABASE_ENV || true
if [ -n "$RESUME" ]; then
  [ -d "$RESUME" ] || { echo "Previous temporary test directory not found."; exit 1; }
  WORK="$(cd "$RESUME" && pwd -P)"
  case "$WORK" in */r-p-real-supabase.*) ;; *) echo "Invalid test directory; refusing to start anything."; exit 1;; esac
  PROJECT="$WORK/project"
  CLI="$WORK/cli/node_modules/.bin/supabase"
  [ -x "$CLI" ] && [ -f "$PROJECT/supabase/config.jsonc" ] || { echo "Incomplete test directory."; exit 1; }
  node -e 'const fs=require("node:fs");const p=process.argv[1];if(JSON.parse(fs.readFileSync(p,"utf8")).project_id!=="realty-academy-local-test")process.exit(1)' "$PROJECT/supabase/config.jsonc"
  # Existing migration copies must match the original; never rewrite applied SQL.
  for migration in "$PROJECT"/supabase/migrations/*.sql; do
    [ -f "$ROOT/supabase/migrations/$(basename "$migration")" ] && cmp -s "$migration" "$ROOT/supabase/migrations/$(basename "$migration")" || {
      echo "Existing migration differs from current source; use a fresh test stack."; exit 1;
    }
  done
  for migration in "$ROOT"/supabase/migrations/*.sql; do
    [ -e "$PROJECT/supabase/migrations/$(basename "$migration")" ] || cp "$migration" "$PROJECT/supabase/migrations/"
  done
  echo "Resuming the existing isolated Academy stack (no CLI reinstall)."
else
  if [ "$KEEP" = 1 ]; then
    # Keep retained fixture/config/logs outside OS-cleaned temporary storage.
    # This folder is explicitly ignored by Git, lint and TypeScript.
    BASE="$ROOT/.academy-local-stacks"
    git -C "$ROOT" check-ignore -q -- .academy-local-stacks/probe || { echo "Private retained directory is not ignored by Git; refusing to create it."; exit 1; }
    [ ! -L "$BASE" ] || { echo "Refusing symlinked retained fixture directory."; exit 1; }
    mkdir -p -m 700 "$BASE"
    node -e 'const s=require("node:fs").lstatSync(process.argv[1]);if(!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o077)!==0)process.exit(1)' "$BASE" || { echo "Retained fixture directory must be private (mode 0700)."; exit 1; }
    WORK="$(mktemp -d "$BASE/r-p-real-supabase.XXXXXX")"
  else
    WORK="$(mktemp -d "${TMPDIR:-/tmp}/r-p-real-supabase.XXXXXX")"
  fi
  PROJECT="$WORK/project"
  mkdir -p "$PROJECT/supabase/migrations" "$PROJECT/supabase/templates" "$WORK/cli"
  cp "$ROOT"/supabase/migrations/*.sql "$PROJECT/supabase/migrations/"
  cp "$ROOT"/tests/fixtures/supabase-real/config.jsonc "$PROJECT/supabase/config.jsonc"
  cp "$ROOT"/tests/fixtures/supabase-real/templates/magic-link.html "$PROJECT/supabase/templates/"
  CLI="$WORK/cli/node_modules/.bin/supabase"
  echo "Installing pinned Supabase CLI in the isolated test directory (no global installation)."
  npm install --ignore-scripts --no-audit --no-fund --prefix "$WORK/cli" --cache "$WORK/npm-cache" supabase@3.5.0 >"$WORK/install.log" 2>&1
fi
# Storage is explicitly opt-in and only changes this disposable project's config.
# Other services remain excluded. Never stop a retained stack automatically.
EXCLUDE="realtime,storage,functions,studio,analytics,pooler"
if [ "$WITH_STORAGE" = 1 ]; then
  EXCLUDE="realtime,functions,studio,analytics,pooler"
fi
node -e 'const fs=require("node:fs");const p=process.argv[1];const c=JSON.parse(fs.readFileSync(p,"utf8"));if(c.project_id!=="realty-academy-local-test")process.exit(1);c.storage={enabled:process.argv[2]==="1",file_size_limit:"25MiB"};fs.writeFileSync(p,JSON.stringify(c,null,2));' "$PROJECT/supabase/config.jsonc" "$WITH_STORAGE"
echo "Private isolated test directory: $WORK"
STARTED=0
STATUS_READY=0
COMPLETED=0
cleanup() {
  if [ "$STARTED" = 1 ] && [ "$KEEP" = 1 ] && [ "$STATUS_READY" = 1 ]; then
    printf '%s\n' "$WORK" > "$RECEIPT"
    if [ "$COMPLETED" = 1 ]; then
      echo "Isolated loopback stack is running for subsequent app testing. Receipt: $RECEIPT"
    else
      echo "A test failed, but the isolated stack remains running for troubleshooting. Receipt: $RECEIPT"
    fi
    return
  fi
  if [ "$STARTED" = 1 ]; then
    "$CLI" stack stop --workdir "$PROJECT" >"$WORK/stop.log" 2>&1 || echo "Local stop did not complete; inspect the isolated test directory."
  fi
  echo "Local-only test directory: $WORK (contains private disposable logs and development credentials; do not share)."
}
trap cleanup EXIT
echo "Starting native Supabase on the Mac (first run downloads verified service binaries)."
# CLI owns only this temp project's local stack and never receives --remote.
if ! "$CLI" stack start --workdir "$PROJECT" --runtime native --eager --exclude "$EXCLUDE" >"$WORK/start.log" 2>&1; then
  if grep -qiE 'template serving.*not supported|does not support.*template' "$WORK/start.log"; then
    # Some native CLI builds do not serve custom templates. Continue testing Auth/REST
    # against captured default mail and real admin-generated OTP, not an invented code.
    echo "Custom template unavailable on this native runtime. Testing real Auth/REST using the local default mail template; numeric email delivery remains unverified."
    node -e 'const fs=require("node:fs");const p=process.argv[1];const c=JSON.parse(fs.readFileSync(p,"utf8"));delete c.auth.email.template;fs.writeFileSync(p,JSON.stringify(c,null,2));' "$PROJECT/supabase/config.jsonc"
    "$CLI" stack start --workdir "$PROJECT" --runtime native --eager --exclude "$EXCLUDE" >"$WORK/start-retry.log" 2>&1 || {
      echo "Native stack failed to start. See $WORK/start-retry.log; no remote database was contacted."; exit 1;
    }
  else
    echo "Native stack failed to start. See $WORK/start.log; no remote database was contacted."
    exit 1
  fi
fi
STARTED=1
"$CLI" status --workdir "$PROJECT" --env --output-format text >"$WORK/status.env" 2>"$WORK/status.log"
grep -q '^DB_URL=' "$WORK/status.env" && grep -q '^API_URL=' "$WORK/status.env" || { echo "Local stack status incomplete."; exit 1; }
STATUS_READY=1
"$CLI" migration up --workdir "$PROJECT" >"$WORK/migrate.log" 2>&1
# Test-only credentials are passed through a mode-0600 temp file, never put in website env files.
echo "Running real Auth/REST/RLS integration tests against the isolated local stack."
ACADEMY_REAL_TEST=1 ACADEMY_REAL_TEST_STATUS="$WORK/status.env" ACADEMY_REAL_TEST_DIR="$WORK" \
node "$ROOT/tests/academy-real-provider.integration.mjs"
COMPLETED=1
