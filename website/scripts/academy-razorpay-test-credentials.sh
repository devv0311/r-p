#!/usr/bin/env bash
# Owner entry only: dedicated Razorpay test credentials, never live.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/.env.academy-razorpay-test"
[ -t 0 ] || { echo "Run in your ordinary Mac Terminal."; exit 1; }
[ ! -e "$DEST" ] && [ ! -L "$DEST" ] || { echo "Private credential file already exists; refusing to overwrite it."; exit 1; }
echo "Enter only keys from the authorized dedicated Razorpay Test Mode dashboard."
IFS= read -rs -p "Razorpay test Key ID (rzp_test_...): " ID; echo
IFS= read -rs -p "Razorpay test Key Secret: " SECRET; echo
printf '%s\0%s' "$ID" "$SECRET" | node -e '
const fs=require("node:fs"),[keyId,secret,...extra]=fs.readFileSync(0,"utf8").split("\0");
if(extra.length||!/^rzp_test_[A-Za-z0-9]{8,120}$/.test(keyId)||!/^[-A-Za-z0-9_]{16,250}$/.test(secret))throw Error("Only a valid Razorpay test key pair is accepted");
fs.writeFileSync(process.argv[1],JSON.stringify({keyId,secret}),{flag:"wx",mode:0o600});
console.log("Private Razorpay test credentials saved. No external request or live change.");
' "$DEST"
unset ID SECRET
