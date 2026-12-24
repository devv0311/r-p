// Node-only signing primitives; called only by the server route, never a client component.
import { createPrivateKey, sign } from "node:crypto";
export const VIDEO_TOKEN_TTL = 600;
export const RESOURCE_TOKEN_TTL = 120;
const id = /^[A-Za-z0-9_-]{8,128}$/;
export function muxPlaybackUrl(playbackId: string, keyId: string, privateKeyBase64: string, now: number) {
  if (!id.test(playbackId) || !id.test(keyId) || !Number.isSafeInteger(now) || now <= 0 ||
      privateKeyBase64.length > 16384 || !/^[A-Za-z0-9+/=\r\n]+$/.test(privateKeyBase64)) return null;
  try {
    const key = createPrivateKey(Buffer.from(privateKeyBase64, "base64"));
    if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return null;
    const expiresAt = now + VIDEO_TOKEN_TTL;
    const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = enc({ alg: "RS256", typ: "JWT", kid: keyId }) + "." + enc({ sub: playbackId, aud: "v", exp: expiresAt, kid: keyId });
    const token = body + "." + sign("RSA-SHA256", Buffer.from(body), key).toString("base64url");
    return { url: `https://stream.mux.com/${playbackId}.m3u8?token=${token}`, expiresAt };
  } catch { return null; }
}
const resourceKey = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}[.](pdf|zip|txt|csv|png|jpg|jpeg|webp|docx|xlsx|pptx)$/;
export function safeResourceSignedUrl(value: unknown, origin: string, objectKey: string): string | null {
  if (typeof value !== "string" || !resourceKey.test(objectKey)) return null;
  try {
    const url=new URL(value);
    if (url.origin !== origin || url.username || url.password || url.hash ||
        url.pathname !== "/storage/v1/object/sign/academy-resources/" + objectKey ||
        !url.searchParams.get("token") || !url.searchParams.has("download") ||
        [...url.searchParams.keys()].some(key=>key!=="token"&&key!=="download")) return null;
    return url.toString();
  } catch { return null; }
}
