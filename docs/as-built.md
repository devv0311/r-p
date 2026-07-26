# As built

What actually shipped, as of the `feat/cinematic-redesign` rebuild. The
other documents in this folder are pre-build planning and several of them
now describe a design that no longer exists; this one is written from the
code.

The code is the source of truth. Where this page and the code disagree,
the code is right and this page is stale.

---

## Page order

One page, one scroll, in the order a hiring conversation goes.

| # | Section | id | What it does |
|---|---|---|---|
| 1 | Hero | `top` | Showreel full-bleed, statement over it, two CTAs |
| 2 | Credits | — | The three developers, on a hairline |
| 3 | Work | `work` | The strip: four campaigns as 9:16 frames |
| 4 | Reach | `reach` | Four audience figures, three linked to source |
| 5 | Practice | `practice` | Five disciplines, one line each |
| 6 | Profile | `profile` | Portrait, story, and the fact ledger |
| 7 | Contact | `contact` | Four direct channels and the form |

Nav labels map to those ids; the header scroll-spy marks the current one.

## Design tokens

All of them live in [`website/src/app/globals.css`](../website/src/app/globals.css)
under `@theme`. Nothing is hard-coded in components.

**Colour.** A cool near-black room lit by one warm source. `--color-void`
is the page, `--color-bone` the limestone text, and `--color-sodium` the
single accent: the light that spills out of a window at dusk, which is the
light this work is shot in. There is no second hue.

Three ink tiers (`bone`, `bone-soft`, `bone-mute`) and two rule weights.
`--color-bone-mute` is pinned at 4.79:1 against the page because it ended
up carrying real content, not just decoration.

**Type.** Three voices, all via `next/font`:

| Role | Face | Where |
|---|---|---|
| Display | Newsreader | Headings, card titles, numerals, the profile lede |
| Body | Archivo | Paragraphs, UI |
| Data | JetBrains Mono | Metrics labels, the hero slate line, form labels |

Set through `.display`, `.display-italic`, `.data`, `.data-sm` in
`globals.css` rather than per-component font utilities.

**Motion.** One curve, `--ease-cine` (expo-out), and three durations.
Nothing overshoots: the reference is a camera move, not a spring. The JS
half of the same system is
[`components/motion/ease.ts`](../website/src/components/motion/ease.ts) —
keep the two in step.

## The strip

The signature, in [`components/work/Strip.tsx`](../website/src/components/work/Strip.tsx).
Every campaign is authored 9:16, so the work is shown as a strip of
vertical frames. Three modes, in order of capability:

- **reduced motion** — a plain grid. No pin, no travel.
- **under 1024px** — native horizontal scroll with snap points.
- **1024px and up** — the section pins and the track tracks sideways.

Geometry is *authored, not measured*: the track width is derived in CSS
from the leader card, the frame count, the gaps and the gutters, so the
section height and the travel distance are correct on the first paint with
no ResizeObserver round trip.

Two things follow from that and are easy to break:

- `min(1, p * span)` is the single expression driving both the track
  transform and the playhead. They are in step only because they read the
  same thing. The progress variable therefore lives on the sticky
  container, which both children inherit from — putting it on the track
  silently breaks the playhead, because an invalid `min()` operand drops
  the whole declaration.
- `HOLD_RATIO` is a fraction of the travel rather than a viewport length,
  which is what makes that span a known multiple and keeps the playhead
  honest.

Hover crossfades the branded cover into the campaign's own reel and dims
the neighbours. The films are 8–12MB each and none is fetched until you
point at a card.

## Content

Everything readable lives in [`website/src/content/`](../website/src/content):
`site.ts` (copy, metrics, nav, socials), `work.ts` (the four campaigns),
`services.ts` (the five disciplines).

**Every number is verified — résumé or owner-provided. Never add one
without a source, and never embellish a campaign outcome.**

Media is convention-based. Drop a correctly named file into the repo-level
`assets/` folder and it appears; leave it out and the section degrades
without breaking. Resolution happens in
[`lib/assets.ts`](../website/src/lib/assets.ts) against a build-time
manifest, so there is no runtime `fs`.

## Non-negotiables

These are load-bearing. Check them after any change to motion or layout.

- **Reduced motion** is read through `usePrefersReducedMotion`, not
  Motion's own hook, because several components branch *structurally* on
  it and Motion's version causes a hydration mismatch. Under it: the strip
  becomes a grid, the hero video never mounts, Lenis never starts, and
  `[data-anim]` transforms are neutralised in CSS.
- **No JS** still renders. Motion serialises its hidden initial state into
  the SSR HTML, so the `<noscript>` block in `layout.tsx` restores every
  `[data-anim]` element and hands scrolling back to the browser.
- **The contact form** must keep working. Same field names, same honeypot
  (`company_url`), same endpoint, same client and server validation.
  Nothing about it depends on animation.
- **Contrast** is WCAG AA across the page, verified by measuring computed
  colours against the lightest point the background gradient paints.
- **The résumé and outbound links** resolve, and external links carry
  `rel="noopener noreferrer"`.

## Verifying

```bash
cd website
npx tsc --noEmit          # types
npx eslint src            # lint
npm run build             # production build
npm run start             # serve it and look at the thing
```

Last measured on the production build at 1440x900: LCP ~1.74s, CLS 0,
FCP ~140ms. Only the hero film loads up front; the work reels stay lazy.
