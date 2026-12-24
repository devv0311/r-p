import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { academyAuthConfig } from "./auth-config";

export async function refreshAcademySession(request: NextRequest) {
  const config = academyAuthConfig();
  let response = NextResponse.next({ request });
  if (!config) return response;
  const client = createServerClient(config.url, config.key, {
    cookieOptions: { ...(config.cookieName ? { name: config.cookieName } : {}), httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        if (headers) for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  // No authentication decisions are made here. The DAL verifies every private request.
  await client.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
