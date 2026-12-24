import "server-only";
import { academyProviderConfig } from "./provider-config";

export function academyAuthConfig() {
  if (process.env.ACADEMY_ENABLED !== "1" || process.env.ACADEMY_AUTH_ENABLED !== "1") return null;
  const provider = academyProviderConfig(process.env);
  if (!provider) return null;
  return { ...provider, cookieName: provider.localTest ? `sb-academy-local-${new URL(provider.url).port}-auth-token` : undefined, signup: process.env.ACADEMY_SIGNUP_ENABLED === "1" && !provider.localTest };
}
