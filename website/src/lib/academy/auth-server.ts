import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { academyAuthConfig } from "./auth-config";
import { safeDestination, type Destination } from "./input";

export async function academyAuthClient() {
  const config = academyAuthConfig();
  if (!config) notFound();
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    cookieOptions: { ...(config.cookieName ? { name: config.cookieName } : {}), httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        // Server Components cannot write cookies; the academy proxy refreshes them.
        for (const {name, value, options} of values) {
          try { jar.set(name, value, options); } catch { /* read-only render */ }
        }
      },
    },
  });
}

export async function requireAcademyUser(destination: Destination = "/academy/learn") {
  const client = await academyAuthClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) redirect("/academy/sign-in?next=" + encodeURIComponent(safeDestination(destination)));
  return { client, user: data.user };
}

export async function requireAcademyStaff() {
  const session = await requireAcademyUser("/academy/admin");
  const { data, error } = await session.client.rpc("academy_is_staff");
  if (error || data !== true) notFound();
  return session;
}
