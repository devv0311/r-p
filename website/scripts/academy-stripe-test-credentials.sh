#!/usr/bin/env bash
# Owner entry only; use an authorized dedicated Stripe sandbox, never a live key.
# Secrets must not be pasted into chat, arguments, shell history, or logs.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/.env.academy-stripe-test"
[ -t 0 ] || { echo "Run in your ordinary Mac Terminal."; exit 1; }
[ ! -e "$DEST" ] && [ ! -L "$DEST" ] || { echo "Private test credential file already exists; refusing to overwrite it."; exit 1; }
echo "Enter the authorized dedicated Stripe sandbox's test-only secret API key."
IFS= read -rs -p "Stripe test secret API key: " API_KEY; echo
printf '%s' "$API_KEY" | node -e '
const fs=require("node:fs");const apiKey=fs.readFileSync(0,"utf8");
if(!/^(?:sk|rk)_test_[A-Za-z0-9_]{16,250}$/.test(apiKey))throw Error("Only a Stripe test or restricted test secret key is accepted");
fs.writeFileSync(process.argv[1],JSON.stringify({apiKey}),{flag:"wx",mode:0o600});
console.log("Private Stripe test credential saved. No provider request or live setting changed.");
' "$DEST"
unset API_KEY
