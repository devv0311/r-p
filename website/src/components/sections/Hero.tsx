import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/motion/Reveal";
import { MaskLines } from "@/components/motion/MaskLines";
import { HeroFilm } from "@/components/media/HeroFilm";
import { heroVideo, heroPoster } from "@/lib/assets";
import { site } from "@/content/site";

/**
 * The opening title.
 *
 * Built as a film's lower third: the reel runs full-bleed and the
 * statement sits low against it.
 *
 * Four elements, no more: role line, headline, one sentence, two
 * buttons. The audience ledger used to close the frame here, but a
 * proof strip inside the hero is still clutter inside the hero, and it
 * pushed the opening past the point where a single moment reads as a
 * single moment. It now opens the page directly underneath, where it
 * does the same job without crowding the title.
 *
 * The load sequence is staged but starts early (0.25s → 1.0s):
 * holding the title off-screen any longer makes the page's own
 * entrance the thing that sets LCP. The page
 * should feel projected, not painted.
 */
export function Hero() {
  const film = heroVideo();
  const still = heroPoster();

  return (
    <section
      id="top"
      aria-label="Introduction"
      /* The top padding is header clearance, and it is deliberately
         larger than the 80px bar. The content below is bottom-aligned,
         so at normal text size this padding is invisible — it only ever
         does anything once the type is large enough for the block to
         reach the top of the frame. That is exactly the case it exists
         for: at 200% the masthead wraps to two lines and grows past
         the bar's usual height, and the slate line was ending up
         underneath it.

         No `overflow-hidden` here either. HeroFilm clips itself, so the
         only thing the section's own clip could ever cut was the type. */
      className="relative isolate flex min-h-[100svh] flex-col pt-[7rem] md:pt-[7.5rem]"
    >
      <HeroFilm src={film} poster={still} />

      <Container className="flex flex-1 flex-col justify-end pb-16 md:pb-24">
        {/* Slate line — role, then route. Both are facts. */}
        <Reveal
          trigger="load"
          delay={0.25}
          y={12}
          className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 md:mb-7"
        >
          <span className="data text-[var(--color-bone)]">{site.role}</span>
          <span
            aria-hidden="true"
            className="h-px w-8 bg-[var(--color-sodium-dim)]"
          />
          <span className="data text-[var(--color-bone-soft)]">
            Gurugram → Dubai
          </span>
        </Reveal>

        <MaskLines
          as="h1"
          trigger="load"
          delay={0.35}
          stagger={0.1}
          /* `overflow-wrap: anywhere` is the zoom guard, not a style
             choice. The clamp floor is in rem, so at 200% text size the
             headline doubles while `vw` does not — "cinematic." then
             overruns the measure and the mask's `overflow: hidden`
             silently ate the right edge of the word. Breaking is worse
             than nothing to look at and better than losing content
             (WCAG 1.4.4); at normal sizes it never triggers. */
          className="display max-w-[15ch] text-[clamp(2.75rem,8.4vw,7rem)] [overflow-wrap:anywhere]"
          lines={[
            site.hero.line1,
            <em
              key="line2"
              className="display-italic text-[var(--color-sodium-text)]"
            >
              {site.hero.line2}
            </em>,
          ]}
        />

        <Reveal
          trigger="load"
          delay={0.7}
          y={18}
          className="mt-6 max-w-[52ch] md:mt-7"
        >
          <p className="text-pretty text-[clamp(1.0625rem,1.3vw,1.25rem)] leading-[1.65] text-[var(--color-bone-soft)]">
            {site.hero.sub}
          </p>
        </Reveal>

        <Reveal
          trigger="load"
          delay={0.85}
          y={18}
          className="mt-7 flex flex-wrap items-center gap-3 md:mt-9"
        >
          <Button href={site.cta.primary.href} variant="primary" withArrow>
            {site.cta.primary.label}
          </Button>
          <Button href="#work" variant="ghost" withArrow>
            See the work
          </Button>
        </Reveal>
      </Container>

    </section>
  );
}
