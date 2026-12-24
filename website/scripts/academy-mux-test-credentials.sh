#!/usr/bin/env bash
# Owner only: secure entry for dedicated test-environment credentials.
# Never paste credentials into chat or shell command arguments.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/.env.academy-mux-test"
[ -t 0 ] || { echo "Run in your ordinary Mac Terminal."; exit 1; }
[ ! -e "$DEST" ] && [ ! -L "$DEST" ] || { echo "Private test credential file already exists; refusing to overwrite it."; exit 1; }
echo "Enter credentials for the authorized dedicated Mux test environment only."
IFS= read -rs -p "Mux Video API token ID: " TOKEN_ID; echo
IFS= read -rs -p "Mux Video API token secret: " TOKEN_SECRET; echo
IFS= read -rs -p "Mux playback signing key ID: " KEY_ID; echo
IFS= read -rs -p "Mux signing private key (base64 PEM, or path to downloaded PEM): " PRIVATE_KEY; echo
# Shell builtin printf; credentials go through stdin to Node, not argv.
printf '%s\0%s\0%s\0%s\0' "$TOKEN_ID" "$TOKEN_SECRET" "$KEY_ID" "$PRIVATE_KEY" | node -e '
const fs=require("node:fs"),crypto=require("node:crypto");
const [id,secret,keyId,keyInput]=fs.readFileSync(0,"utf8").split("\0");
if(!/^[A-Za-z0-9_-]{8,200}$/.test(id)||!/^[-A-Za-z0-9_+=/]{16,300}$/.test(secret)||!/^[-A-Za-z0-9_]{8,128}$/.test(keyId))throw Error("Invalid credential identifiers");
let keyBase64=keyInput.trim();
if(keyBase64.startsWith("/")||keyBase64.startsWith("~/")){
 let p=keyBase64.replace(/^~\//,process.env.HOME+"/");
 let file=fs.readFileSync(p);if(file.length>12288)throw Error("Signing key too large");
 keyBase64=file.toString("base64");
}
if(!/^[A-Za-z0-9+/=\r\n]+$/.test(keyBase64)||keyBase64.length>16384)throw Error("Invalid signing key format");
const key=crypto.createPrivateKey(Buffer.from(keyBase64,"base64"));
if(key.asymmetricKeyType!=="rsa"||(key.asymmetricKeyDetails?.modulusLength??0)<2048)throw Error("Invalid RSA key");
fs.writeFileSync(process.argv[1],JSON.stringify({tokenId:id,tokenSecret:secret,keyId,privateKeyBase64:keyBase64}),{flag:"wx",mode:0o600});
console.log("Private test credential file saved. No account or production setting was changed.");
' "$DEST"
unset TOKEN_ID TOKEN_SECRET KEY_ID PRIVATE_KEY
