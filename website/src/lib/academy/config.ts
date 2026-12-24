import "server-only";

/** Everything is disabled by default. No real merchant/service access. */
export function academyConfig() {
  const enabled = process.env.ACADEMY_ENABLED === "1";
  const productionDeployment = process.env.VERCEL_ENV === "production";
  return {
    enabled,
    demoEnabled: enabled && process.env.ACADEMY_DEMO_ENABLED === "1" && !productionDeployment,
    catalogueEnabled: enabled && process.env.ACADEMY_CATALOGUE_ENABLED === "1",
  };
}
