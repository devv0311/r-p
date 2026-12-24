# Academy verification

Run `npm ci`, `npm run sync-assets`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` from `website/`. The foundation test uses the first real SQL migration and synthetic Supabase role/JWT emulation. The authentication/draft test applies the first four migrations; the delivery and release/checkout suites cover the fifth and sixth in local embedded PostgreSQL; no external project or real users. The tests also cover redirect/input validation and contact validation. Run on a Node release supporting TypeScript stripping (Node 24+).

## Optional browser smoke (not live Supabase)

The guarded fixture intercepts all requests to the synthetic provider hostname in-process. This exercises the actual Next routes, server actions, SDK cookies and browser behavior, but does **not** prove real Auth, PostgREST or RLS integration (the SQL tests separately cover relational privileges). It has no real credentials or data, and is never imported by the app. Start a loopback-bound server after the build:

```sh
ACADEMY_ENABLED=1 ACADEMY_DEMO_ENABLED=1 ACADEMY_CATALOGUE_ENABLED=0 \
ACADEMY_AUTH_ENABLED=1 ACADEMY_SIGNUP_ENABLED=0 ACADEMY_LOCAL_PROVIDER_MOCK=1 \
ACADEMY_SUPABASE_URL=https://checkpoint-test.supabase.co \
ACADEMY_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test \
NODE_OPTIONS="--require=./tests/fixtures/academy-provider-mock.cjs" \
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3097
```

- Open `http://127.0.0.1:3097/academy/learn` and confirm internal sign-in redirect.
- Use **learner@example.invalid** and synthetic code **246810** (first request the code; no email is sent). Continue to the available test course and mark the text lesson complete. Confirm completion updates, direct admin URL denied, and sign out.
- Open `/academy/admin`, sign in as **staff@example.invalid** with the same synthetic code. Create a draft, two modules and two text lessons within a module. Move the second module and second lesson up, confirm the saved order and disabled boundary controls; verify data persists while this disposable process runs, no publish action. Staff without enrolment cannot open learner content.
- Resize to 320px, 390px and 1200px; check keyboard access, labels, layout, headings and no scroll overflow. Local Vercel-only analytics resources may return 404 outside Vercel.
- Stop the mock server when done. All simulated data disappears. Never use this fixture, its code, or dummy URL in a deployment, shared staging or real project.

Before launch, separately verify real provider OTP/session lifecycle, RLS, request rate limits, MFA/staff provisioning, origin policy and cookies on an isolated authorized HTTPS deployment. Payment, publication and video are not enabled.

## Genuine local Supabase integration (owner Terminal)

The supported experimental native stack avoids installing a container engine on
Apple silicon. See the [official native runtime guide](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes).
The agent cannot independently start the native runtime in the restricted workspace. The owner Terminal started it, applied all four migrations, and successfully completed the corrected genuine API integration suite. Direct test-only PostgreSQL provisioning checks that Auth and SQL connections reach the same database and records redacted failures in private logs.

Run only from the ordinary Mac Terminal (from the website directory):

```sh
npm run test:academy:real -- --keep-running
```

The runner installs the pinned official CLI into a private temporary directory,
copies the project migrations to a new disposable project, starts Auth/REST/DB
and a local email capture service (Storage and other optional services excluded), and tests real services using synthetic
`example.invalid` test identities. First run downloads verified binaries into the normal per-user Supabase CLI state/cache directory. Only the new temporary project is targeted.
The test waits for a short-lived access token to expire; allow a few minutes.
It creates no hosted project, no real email or payment, and never uses
`--remote`. Secrets stay outside the repository in a private temporary file.
Do not paste the contents of the raw status/log files into chat.

If native custom templates are unavailable, the fallback verifies actual local
mail capture and a genuine admin-generated OTP rather than pretending the
numeric-code email template worked. Such a result explicitly leaves actual
numeric template delivery unresolved.

The optional flag retains a successfully started loopback instance for
subsequent app testing or troubleshooting even when a later integration test fails, recording only its temporary directory in the
git-ignored `.env.academy-local-test-receipt`. To stop just that instance:

```sh
npm run test:academy:real -- --stop
```

Without `--keep-running`, the test stops its own stack when done.
To restart a previous stopped disposable test project without reinstalling the
CLI or rewriting applied migrations, use:

```sh
npm run test:academy:real -- --keep-running --resume "/path/to/previous/r-p-real-supabase.XXXXXX"
```

Only the matching isolated test directory is accepted; the runner refuses
an existing migration changed since the prior run.
The website can point to the local test API only in `next dev` with
`ACADEMY_ENABLED=1`, `ACADEMY_AUTH_ENABLED=1`,
`ACADEMY_SUPABASE_LOCAL_TEST=1`, and the generated local **publishable**
key (the secret key never belongs in website configuration). The address must
be an explicit `http://127.0.0.1:<port>` bare origin. Any Vercel or production
runtime rejects this exception. Real provider integration and actual browser tests passed against the owner-run local stack. Managed staging and production deployment remain separate, untested gates.


## Genuine app browser regression

With the isolated local stack retained by the owner-run test:

```sh
# Explicitly creates NEW synthetic learner, staff, other user and test course.
npm run test:academy:browser:fixture

# Starts the real Academy on loopback only, not connected to any hosted project.
npm run dev:academy:real
```

The fixture prints only synthetic identities, identifiers and the local mail
capture address; no credentials. Use it for the existing browser scenarios,
request an actual email code and retrieve it from the local mailbox (test
identities only). The browser tests verified the public course, invalid OTP,
deep-link resumption, HttpOnly/SameSite=Lax session cookies, completion after
reload and expiry, refresh rotation, role and enrolment denial, staff draft
ordering/readiness, draft isolation, local sign-out and mobile widths.

To test immediate revocation on just the latest synthetic fixture order:

```sh
npm run test:academy:browser:fixture -- refund
```

The action verifies the synthetic checkout/provider/learner identity and
paid state before changing that test record. It does not contact any payment
processor. Existing real users and commercial orders must never be used in
these fixtures. The preview is intentionally labelled synthetic local test.
Stop the app with Ctrl+C; keep or stop the test stack separately using the
documented owner-run command. The app preview uses the local publishable key
only and never exposes the privileged fixture connection to Next.


## Protected delivery and release/checkout integration

The existing owner-run native stack now has all seven migrations. For a retained
older disposable stack, the guarded migration helper validates its fixture,
byte-matches existing SQL and applies only known local migration files, recording
the statements and versions in the genuine migration history:

```sh
npm run test:academy:migrate:local
```

For a repeatable genuine media/release/checkout API regression, provision a fresh
synthetic **paid** browser fixture and then run the media integration suite:

```sh
npm run test:academy:browser:fixture
npm run test:academy:media:real
```

The integration script creates synthetic video and resource pointer records only.
It checks genuine local Auth, REST, scoped delivery, progress, draft attachment
metadata and denial of incomplete review. Positive publication, price/checkout
and fulfilment are exercised in a rollback-only PostgreSQL transaction; neither
database gate is persistently enabled. Do not run against any hosted project.
Afterward, refund only the synthetic fixture order to verify grant revocation.

The browser regression used actual application sign-in and signed video route
with a temporary RSA key, generated local HLS chunks and interception of
all Mux stream requests. This proves player startup, resume and persisted
progress in the isolated fixture, not a real Mux asset, live token validation or
a long-session real-provider refresh. Actual native Storage is not enabled:
resource signing failed closed, and the optional bucket policy was tested
against an embedded Storage schema contract. Real upload, signed download,
provider rights/captions checks and browser renewal must be validated in a
separately authorized isolated provider setup before enabling delivery.


## Media ingestion verification

Migration 007 and the Mux parser/signature tests cover staff/course scope, disabled
gates, exact identity binding, wrong capability, single job, test-asset exclusion,
non-test owner approval, replay handling, provider duration, and signed-only asset
validation. The optional Storage schema contract tests exact insert grants, no
overwrite, unverified/invalid object rejection, independent rights approval,
and metadata disappearance.

The retained genuine native stack can exercise actual Next and Auth/REST with
a strictly intercepted Mux API. With a previously provisioned synthetic browser
fixture, run:

```sh
npm run test:academy:migrate:local
npm run test:academy:ingest:browser
```

This starts only a loopback-bound development preview on 3099 and temporarily
enables **test-only** video reservations in the disposable local DB with a
fresh scope-limited random capability. It also enables the resource reservation
gate to test fail-closed Storage behavior. Use synthetic files and intercept all
browser requests to the mock `storage.googleapis.com/academy-local-fixture/`
URL; no requests should reach any vendor. The native fixture has a six-minute
timeout and restores both gates and capability on normal shutdown/Ctrl+C.
Do not run this fixture simultaneously with other tests or in hosted staging.
The actual regression intercepted the MP4 bytes, exercised processing and ready
webhooks through real Next, checked forged requests/replays, and confirmed
the test asset remained ineligible for release.

### Optional genuine Storage service

Current retained native stack excluded Storage; attempts to run the genuine
Storage test returned the explicit unavailable result before any mutation.
If the owner later authorizes restarting a disposable local stack with Storage,
the native runner supports `--with-storage`. Existing kept-running stack
receipts are protected: stop/resume or start a fresh isolated stack only from
the owner Terminal, never a hosted project. Example fresh test after authorized
local stop:

```sh
npm run test:academy:real -- --with-storage --keep-running
npm run test:academy:browser:fixture
npm run test:academy:storage:real
```

The optional genuine Storage test checks for the actual service, validates private
bucket and fixture identity, installs optional policies only in that isolated
database, uploads a synthetic text file through a user-scoped signed grant,
checks exact-path/role/overwrite and draft download denial, verifies actual bytes
through privileged test tooling and checks server metadata and independent rights
review. It restores its gate and removes its own uploaded object through the
Storage API. This positive path has not yet run with true Storage. Managed
provider upload, processing, signed playback/download, renewals, large-file
resumability, scanning and operational monitoring remain separate acceptance gates.


### Complete the two real Phase 4 acceptance checks

The retained stack may be restarted with Storage in the ordinary owner Mac
Terminal (only the disposable local stack, no hosted service):

```sh
npm run test:academy:storage:enable
```

This validates the original synthetic staff identity and disabled gates,
backs up its config, stops the same stack without reset/destroy, starts it
with Storage enabled, updates the private receipt and runs the genuine
Storage test. If startup fails it attempts to restore the original composition.
The Storage suite now also temporarily prepares an isolated synthetic
published fixture and synthetic fulfilled order so a genuine entitled learner
can download the exact bytes using the application URL validator; anonymous,
unentitled and refunded requests for new grants must fail. It leaves no
live gate or real content, and removes its own synthetic object.
The current restricted session cannot create a native service because the
CLI owner state database is read-only; the command is intended for the
ordinary owner Terminal. No retained stack was automatically stopped.

For the genuine Mux acceptance, the owner must sign in to a dedicated
authorized test environment and provision an environment-scoped Video API
token and playback signing key. Use the private credential-entry command
in the ordinary Terminal; secrets are not printed or included in args and
the mode-0600 file is git-ignored. Do not use production credentials or share
them in chat. Mux test assets only; never enable paid assets or billing.

```sh
npm run test:academy:mux:credentials
npm run test:academy:mux:real
```

The latter needs FFmpeg and the healthy retained synthetic Supabase stack.
It invokes the actual Next staff endpoint through a genuine local session,
uploads a generated four-second clip to the provider's verified test upload
grant, polls actual readiness, verifies that test asset cannot be released,
and fetches/decodes the genuine signed HLS stream while checking unsigned and
expired grants fail. It does not create a signing key, expose a public webhook
or enable commercial release, and resets its own test gate. Actual Mux test
assets expire automatically under provider rules. The owner-run genuine Storage test has now passed on the retained native stack. Actual Next protected route acceptance also passed with the optional app test below. Owner-approved dedicated Mux test credentials are now provisioned privately; the genuine positive Mux test passed through the actual staff route, authoritative test-asset processing, signed HLS and FFmpeg decode, with unsigned/expired playback denied. Both genuine Phase 4 acceptance checks passed.


Optional actual application route check on the running genuine Storage stack:

```sh
ACADEMY_STORAGE_APP_TEST=1 npm run test:academy:storage:real
```

This starts and stops a dedicated loopback Next development preview on 3102,
uses genuine synthetic SSR sessions and tests the actual scoped 303 redirect,
no-store response, byte equality, unauthenticated/unauthorized 404 and
post-refund 404. This check passed after the owner enabled Storage.


Genuine Mux acceptance was completed with the dedicated Development
environment and separate scoped Video read/write token and playback signing
key; application and database gates were restored. The actual Direct Upload
API now returns Mux direct-uploads subdomains (see [Mux's domain change notice](https://www.mux.com/docs/changelog/direct-upload-domain-change)); the pure validator accepts only the direct-uploads hostname family and legacy
GCS, rejects lookalikes, userinfo, ports and unexpected origins, and requires
an authenticated upload query. Do not broaden this to arbitrary URLs.
The mode-0600 local test credential file is already present; no credential
entry command is needed unless the owner intentionally rotates keys.

## Commerce acceptance

```sh
# Actual Next development routes and pages; embedded PostgreSQL executes
# every migration and RLS policy. Auth and the REST wire protocol are simulated.
npm run test:academy:commerce:app

# Owner Terminal if the retained genuine native project is stopped:
npm run test:academy:resume
# With the healthy native project, apply remaining migration(s) and execute
# the same acceptance suite using real local Auth and PostgREST:
npm run test:academy:commerce:real
```

Both acceptance suites use only a temporary loopback Next preview (3115), a
local hosted payment simulator (3116), unique synthetic course fixtures and a
separate test-only capability/refund approver. The embedded variant uses 3117
and never reads the native receipt or any vendor credentials. It is not a
replacement for genuine native Auth/REST acceptance. The native suite checks
the exact retained fixture identities and existing disabled business gates,
enables only synthetic commerce for the run, and returns the courses to draft,
revokes the synthetic entitlements, removes the temporary approver and clears
its own adapter/checkout controls. It retains the synthetic payment ledger for
audit rather than forging refund/deletion state.

Expected checks: canonical quote, anonymous/cross-origin/wrong selection,
concurrent checkout idempotency, signed raw callback and forged signature,
authoritative snapshot instead of trusting event text, amount mismatch, replay
and changed-digest denial, one verified payment and entitlement, per-user
history/lesson isolation, printable payment record, partial/full verified
refund and independent approver, immediate full refund/dispute access denial,
late capture review, missed callback reconciliation and hosted expiry.
The embedded actual application and genuine native acceptance both passed. The genuine native suite applied migration 008; all eight migration records and disabled business controls were independently verified afterward. The optional browser fixture also passed both hosted no-pay and successful synthetic browser returns, 24 layout checks across eight states at 1200/390/320 pixels, keyboard checkout, and staff/approver separation.

To repeat the optional browser test with an authorized local Playwright runner, generate a random 64-character hex challenge in memory, enable `ACADEMY_COMMERCE_BROWSER_TEST=1` and set `ACADEMY_COMMERCE_BROWSER_TOKEN` for the same native test command. While the bounded loopback checkpoint is available, invoke the test-only `runCommerceBrowser(page, token)` exported by `tests/fixtures/academy-commerce-browser-driver.mjs`. The helper transfers only disposable synthetic session cookies through a one-use, challenge-guarded loopback channel and uses fresh browser contexts. Never expose the challenge or cookies in logs. The driver reports completion and closes its contexts; the harness times out and restores test gates even if browser acceptance fails. No application endpoint or actual account data is involved.

The Stripe Checkout test adapter is contract-tested with the pinned documented
API shape and a fixed HTTPS API origin; only test credentials/objects and a
separate explicit test flag are accepted. Do not use real payment, customer or
card data. Real Stripe test-mode acceptance requires separately authorized
merchant account and credentials plus local webhook forwarding. Commercial
tax treatment, refund policy, actual first course, seller entity and settlement
country, and staging/production approval remain open. The current tests use
INR/USD/AED synthetic amounts and zero tax; this is not a launch policy.

## Stripe-specific qualification

The Stripe adapter has now also passed the actual Next application against an
offline Stripe-shaped API fixture and embedded PostgreSQL/RLS (simulated Auth
and REST, not native Supabase or genuine Stripe). Run:

```sh
npm run test:academy:stripe:app
```

The guarded preload substitutes only the exact fixed Stripe API HTTPS origin
when the exact fake test key and loopback fixture configuration are present.
Other external fetches are refused. No real Stripe key, account, card or API
request is used. This test asserts canonical hosted redirect, concurrent
reservation, decline and unpaid denial, forged/live/tampered callback
rejection, authoritative session/PaymentIntent/charge reads, partial/full
refund binding, separate approval, exact retry, dispute/expiry/late capture,
missing callback reconciliation and learner isolation.

The genuine provider runner passed on 12 December 2026 against the dedicated Stripe UAE sandbox, native Supabase, and official Stripe CLI:

```sh
# Owner Terminal only, once an eligible dedicated Stripe sandbox exists:
npm run test:academy:stripe:credentials
# Requires the official current Stripe CLI, healthy isolated native database,
# and a fresh one-use browser test challenge handled by the test operator.
npm run test:academy:stripe:real
```

Entry accepts only `sk_test_` or `rk_test_` keys through hidden stdin and
writes a non-overwriting private git-ignored credential file. Never enter a
live key or share keys in chat. The genuine runner refuses to contact Stripe
without a valid test credential, official Stripe CLI and a local browser
challenge. A read-only test-mode balance check precedes provider work; CLI
listens only in sandbox mode for the selected events from the same account,
forwards to the exact loopback webhook, and obtains a signing secret in memory.
The dedicated key must permit test balance/session/payment intent/charge/refund
reads, checkout/refund writes and the official test listener as applicable.
The operator must verify the genuine hosted page visibly indicates test mode
and use only Stripe's published synthetic card and fictitious test fields.
The browser return is not proof of capture: the genuine forwarded signed event
and actual authoritative provider reads must verify the ledger and entitlement.
The runner provisions synthetic USD 10.00 quotes only in the known isolated
native database, tests actual local app refund and expiry, then locks its own
checkout/refund controls, drafts its fixture courses and revokes its grants.
No production webhook, live action, billing, bank data or public deployment.

The prior Stripe registration page confirmed India requires an invitation.
The owner confirmed UAE residency and requested UAE bank settlement, then
clarified Rahul is an unregistered individual with an ordinary employee work
permit, not a qualifying trade licence or freelancer permit. Stripe Checkout UAE
remains the selected sandbox/technical candidate. Live activation is blocked
until the owner obtains appropriate authorization for the actual business
activities and verifies a compatible UAE bank and provider eligibility.
Use the dedicated sandbox for checkout qualification. The owner restored the retained private native stack on 12 December, and the genuine checkout, signed capture, refund, expiry, and cleanup assertions passed.

### Restore the unavailable native test fixture (owner Terminal)

The previous temporary directory was no longer present. The old private
receipt is preserved until the owner explicitly invokes the archive command.
It refuses to act if the retained directory still exists and does not stop,
reset or delete a stack.

```sh
npm run test:academy:real -- --archive-stale-receipt
npm run test:academy:real -- --with-storage --keep-running
npm run test:academy:browser:fixture
```

Fresh `--keep-running` uses a private mode-0700 fixture folder beneath
`website/.academy-local-stacks/` (ignored by Git, ESLint and TypeScript), rather
than an OS-cleaned temporary directory. It retains local synthetic fixture
configuration, CLI and test logs only; do not share the directory or its
development credentials. Native CLI owner-state permissions still require
ordinary owner Terminal execution. If a fresh bootstrap installed the CLI but
failed to create the owner-state directory, resume that exact prepared fixture
in the ordinary Terminal with `npm run test:academy:real -- --with-storage --keep-running --resume <private-fixture-path>`, then run the browser fixture command. Do not archive a valid receipt or start competing stacks. On 11 December the official pinned npm package `@stripe/cli@1.56.2` was installed and version-verified inside the prepared ignored fixture under `stripe-cli/node_modules/.bin`; prepend that exact binary directory to PATH for genuine tests (no global install needed). No secret was entered. One-off non-retained tests continue to use temporary storage.

## Razorpay qualification — retained inactive alternative

Previously shortlisted for Indian onboarding (superseded by the owner's UAE
settlement and licence/permit confirmation). Razorpay Standard Payment Links
remain available for strictly offline regression; do not continue real Razorpay
onboarding or activate its adapter for the current UAE payment direction.
Stripe Checkout UAE is the selected technical candidate. Migration 009 extends existing
capability-bound commerce, leaves every business gate disabled, and adds
Razorpay-specific reference checks plus raw digest replays protection beyond
the unsigned delivery ID. The migration was verified in embedded PostgreSQL,
not yet the genuine native stack.

```sh
npm run test:academy:razorpay:app
```

Actual Next, real embedded PostgreSQL/RLS, simulated Auth/REST and a strictly
offline Razorpay-shaped API fixture exercised the exact hosted-link server
contract, INR/USD/AED canonical quotes, concurrent unique reference recovery,
no customer PII or notifications, raw HMAC and delivery-id/raw-digest replay
denials, authoritative captured-payment association (including the documented
exact order fallback), bounded refund/dispute lists, partial/full refund and
stable X-Refund-Idempotency, separate approver, learner access/receipt isolation,
expiry, late capture/disputes and missing-callback reconciliation. The local
preload intercepts only the exact fake test-key/fixed API origin and refuses
external fetch. This is not a provider API test.

Once the owner has completed authentication to an authorized Razorpay Test Mode
account, enter only its dedicated test keys in the ordinary Mac Terminal:

```sh
npm run test:academy:razorpay:credentials
# Operator supplies a fresh private one-use browser challenge as documented:
npm run test:academy:razorpay:real
```

The latter fails closed without a private mode-0600 test key pair, healthy
known isolated native fixture with migration 009, and explicit one-use browser
challenge. It performs a read-only exact test reference preflight followed by
at most two synthetic INR 10.00 links, genuine hosted test-card payment,
authoritative API reconciliation, approved test refund and cancellation.
No real customer information or card. Browser completion alone does not grant
access. Return to the local Academy order history to check verification;
no loopback callback URL is sent to the payment provider. The external signed
webhook delivery requires an explicitly authorized HTTPS staging endpoint;
there is no public tunnel or production webhook in the local runner. If
refunds are not yet processed within the bounded test, the check remains
pending rather than fabricating success. Test gates are restored and only
run-specific open payment links are cancelled. No billing, live payment
activation, bank details, or commercial account activity by automation.

Account sign-in/creation and legal terms are completed manually by the owner;
test credential creation is separate and requires owner authorization.
