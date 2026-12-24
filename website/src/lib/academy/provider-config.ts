// Pure validator shared by the server-only catalogue and authentication clients.
// The loopback exception is exclusively for opt-in local development; never a deployment.
export function academyProviderConfig(env: Record<string, string | undefined>) {
  const url = env.ACADEMY_SUPABASE_URL?.trim();
  const key = env.ACADEMY_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null;

  if (/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
    return { url: url.replace(/\/$/, ""), key, localTest: false };
  }

  const loopback = /^http:\/\/127\.0\.0\.1:([1-9]\d{3,4})\/?$/.exec(url);
  const port = loopback ? Number(loopback[1]) : 0;
  if (env.NODE_ENV !== "development" || env.ACADEMY_SUPABASE_LOCAL_TEST !== "1" ||
      env.VERCEL_ENV || !loopback || port < 1024 || port > 65535) return null;
  return { url: url.replace(/\/$/, ""), key, localTest: true };
}
