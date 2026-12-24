# rahuljakhar.com — portfolio website

Single-page portfolio for **Rahul Jakhar**, luxury real estate content
creator. Next.js (App Router) + Tailwind CSS 4, statically prerendered,
dark-first editorial design. How the built system fits together is in
[`docs/as-built.md`](../docs/as-built.md); the rest of `docs/` is pre-build
planning.

## Getting started

```bash
npm ci
npm run dev        # syncs assets, then starts next dev
```

Open <http://localhost:3000>.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Sync assets (predev), start the dev server |
| `npm run build` | Sync assets (prebuild), production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint (flat config, eslint-config-next) |
| `npm run sync-assets` | Mirror `../assets` + `../resume` into `public/` and regenerate `src/generated/assets.ts` |

## How content works

- **Copy & config** — all text, metrics, nav, and socials live in
  [`src/content/site.ts`](src/content/site.ts); projects in
  [`src/content/work.ts`](src/content/work.ts); services in
  [`src/content/services.ts`](src/content/services.ts). All numbers are
  verified (résumé / owner-provided) — never invent metrics.
- **Media** — drop files into the repo-level `assets/` folder (see
  [`../assets/README.md`](../assets/README.md)); `scripts/sync-assets.mjs`
  copies them into `public/assets/` and emits a manifest so resolution is
  pure data (no runtime `fs`). Sections gate themselves on available content.
- **Résumé** — the newest PDF in the repo-level `resume/` folder is served at
  `/Rahul-Jakhar-CV.pdf`.

## Environment

Copy `.env.example` to `.env.local`. Nothing is required to run; without a
Resend API key an otherwise valid form returns an unavailable response; submissions are not logged.

| Variable | Purpose |
|---|---|
| `CONTACT_PROVIDER_API_KEY` | Resend API key for contact-form delivery |
| `CONTACT_TO_EMAIL` | Destination inbox (defaults to the address in `site.ts`) |
| `CONTACT_FROM_EMAIL` | Verified sender (`onboarding@resend.dev` works for testing) |
| `NEXT_PUBLIC_SITE_URL` | Production origin for canonical URLs / OG / sitemap |
| `ACADEMY_ENABLED` | Master Academy runtime switch; default 0 |
| `ACADEMY_DEMO_ENABLED` | Synthetic design preview only; default 0; Vercel production blocked |
| `ACADEMY_CATALOGUE_ENABLED` | Optional public published course read API; default 0 |
| `ACADEMY_AUTH_ENABLED` | Optional invited email-code auth and learner/staff routes; default 0 |
| `ACADEMY_SIGNUP_ENABLED` | Allow signup from app; default 0. Disable signup at provider too. |
| `ACADEMY_SUPABASE_URL`, `ACADEMY_SUPABASE_PUBLISHABLE_KEY` | Authorized managed HTTPS test project; no service-role secret in app. |
| `ACADEMY_SUPABASE_LOCAL_TEST` | Explicit local-only exception, default 0; accepts development loopback origins only, blocked for production/Vercel. |
| `ACADEMY_VIDEO_DELIVERY_ENABLED` | Signed-video candidate route; default 0. Requires auth and isolated signing configuration. |
| `ACADEMY_RESOURCE_DELIVERY_ENABLED` | Private resource candidate route; default 0. Requires auth and separately authorized Storage provisioning. |
| `ACADEMY_MUX_SIGNING_KEY_ID`, `ACADEMY_MUX_SIGNING_PRIVATE_KEY_BASE64` | Server-only candidate signing credentials; never commit, expose to client, or use production credentials for test fixtures. |
| `ACADEMY_VIDEO_UPLOAD_ENABLED`, `ACADEMY_RESOURCE_UPLOAD_ENABLED` | Separate staff media ingestion flags, default 0. |
| `ACADEMY_MEDIA_ORIGIN` | Exact authorized site origin (HTTPS, explicit loopback-only development exception). |
| `ACADEMY_MUX_API_TOKEN_ID`, `ACADEMY_MUX_API_TOKEN_SECRET`, `ACADEMY_MUX_WEBHOOK_SECRET` | Server-only candidate API/webhook configuration, blank by default. |
| `ACADEMY_MUX_TEST_ASSETS` | Defaults to 1, test uploads cannot be released. |
| `ACADEMY_MEDIA_ADAPTER_CAPABILITY` | Separately provisioned random 32-byte lower-hex scope-limited capability; only its SHA-256 is retained privately by DB. |

## Academy (local development)

The original portfolio stays at `/`. The academy is unlisted and disabled by default.
The public preview is synthetic, and the optional auth and catalogue paths require
approved isolated provider configuration and all nine source migrations. Keep all flags off
in production until approval. Owner release and checkout reservation also have
disabled private database gates. Staff can prepare media shells, upload privately in an authorized isolated configuration, and request independent review; there is no publish action. No real checkout, publication or real signup is enabled. The previous retained native test project passed genuine Storage upload/download, signed Mux free test assets, migration 008 and genuine local commerce/browser acceptance. Its temporary directory is currently unavailable; owner-authorized isolated bootstrap is needed for new genuine native checks. The optional `supabase/optional/academy_private_resource_bucket.sql` is for an explicitly authorized isolated Storage-enabled project only. Video and resource grants are short-lived (10 and 2 minutes);
refund/expiry blocks new grants, not copies or already-issued unexpired grants.
Never treat signed links as DRM.

Media ingestion is independently disabled in both environment and database.
The Mux candidate requests an exact-origin, short-lived direct upload and a
signed-only asset, tracks the exact upload/asset identity, validates signed
webhooks against raw request bytes, and refreshes status through the provider
API. Test assets never become deliverable. The app deliberately contains no
service-role credential. The scoped adapter capability is secret; do not log
RPC request bodies or export it. Provision/rotate it through authorized private
operator tooling, not client code, and keep live ingest disabled until
provider budget, quotas, recovery, and staging are approved. Independent owner
review remains required; a detected caption track does not prove quality.

`supabase/optional/academy_private_resource_ingest.sql` extends the previous
bucket contract only in an explicitly authorized Storage-enabled isolated
project. Exact existing draft path, user reservation, private bucket, size/MIME
metadata and no-overwrite rules apply. Real file inspection and malware review
remain necessary, and signed upload grants cannot be revoked individually.
The UI currently uses a direct PUT instead of a resumable large-file uploader.
Post-publication external asset changes and reconciliation require an operator
workflow before production. Live media/account/launch decisions remain open.

Stripe Checkout is the selected sandbox integration. The 12 December sandbox
test verified checkout, signed events, enrolment, refunds and expiry against
the isolated local database. The Razorpay adapter is retained for regression
testing. Checkout, refunds, reconciliation controls and the learner payment
history use the local test environment. The test database controls default
to disabled. [Commerce verification](tests/README.md#commerce-acceptance)

### Stripe webhook on Vercel Preview

The Stripe callback has a separate opt-in for an approved Preview branch.
The endpoint requires the exact HTTPS branch URL, a dedicated staging
Supabase project, a test-only restricted Stripe key with read access, a
sandbox endpoint signing secret and a separate database capability.
Configure these values only for the approved branch using the names in
`.env.example`. The production deployment rejects this configuration.

For a staging test, prepare a synthetic order bound to its sandbox Checkout
session in the isolated database. Enable the Stripe test adapter for that
database only. Send a signed sandbox event to `/api/academy/commerce/stripe`.
Verify one receipt and one entitlement for a paid order, idempotent delivery,
refund reconciliation and revocation. Check that the preview protection
settings allow Stripe to reach this route. The interactive checkout remains
local. The staging callback requires a pre-bound synthetic order.

See [verification, synthetic and genuine local browser testing, and the Supabase runner](tests/README.md). The owner-started disposable stack can be inspected with `npm run dev:academy:real`; this uses an explicit loopback-only development configuration and has a synthetic-data banner.
Never seed genuine user data or private media in Git or public asset directories.

## Deploying

Built for Vercel (analytics activate automatically there), but any Node host
that runs `npm run build && npm run start` works. Set `NEXT_PUBLIC_SITE_URL`
to the production origin.

## Clean-checkout verification

```bash
npm ci
npm run sync-assets # generates src/generated/assets.ts (not tracked)
npm run lint
npm run typecheck
npm test
npm run build
```

See the root `PROJECT_STATUS.md` for the education-platform migration status.
