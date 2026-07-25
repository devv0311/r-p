import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/motion/Reveal";
import { MaskLines } from "@/components/motion/MaskLines";
import { HeroFilm } from "@/components/media/HeroFilm";
import { heroVideo } from "@/lib/assets";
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

  return (
    <section
      id="top"
      aria-label="Introduction"
      className="relative isolate flex min-h-[100svh] flex-col overflow-hidden pt-20 md:pt-24"
    >
      <HeroFilm src={film} />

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
          className="display max-w-[15ch] text-[clamp(2.75rem,8.4vw,7rem)]"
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
