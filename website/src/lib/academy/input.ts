export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Destination = "/academy/learn" | "/academy/admin" | "/academy/orders" | "/academy/admin/commerce" | `/academy/learn/${string}` | `/academy/checkout/${string}` | `/academy/orders/${string}`;
export function safeDestination(value: unknown): Destination {
  if (value === "/academy/admin" || value === "/academy/learn" || value === "/academy/orders" || value === "/academy/admin/commerce") return value;
  if (typeof value === "string" && /^\/academy\/(checkout|orders)\//.test(value) && UUID.test(value.split("/").at(-1)??"") && value.split("/").length===4) return value as Destination;
  if (typeof value === "string" && value.startsWith("/academy/learn/")) {
    const segments = value.slice("/academy/learn/".length).split("/");
    if ((segments.length === 1 || segments.length === 2) && segments.every(segment => UUID.test(segment))) {
      return value as Destination;
    }
  }
  return "/academy/learn";
}
export function cleanEmail(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}
export function boundedString(value: FormDataEntryValue | null, max: number, required = false): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length <= max && (!required || text.length > 0) ? text : null;
}
