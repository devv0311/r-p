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
 * Built as a film's lower third: the reel runs full-bleed, the
 * statement sits low against it, and the verified audience closes the
 * frame as a ledger — who he is, why he's different, and the proof,
 * before a single scroll.
 *
 * The load sequence is staged but starts early (0.25s → 1.0s):
 * holding the title off-screen any longer makes the page's own
 * entrance the thing that sets LCP. The page
 * should feel projected, not painted.
 */
export function Hero() {
  const film = heroVideo();
  const headline = site.metrics.filter((m) => !m.reachOnly);

  return (
    <section
      id="top"
      aria-label="Introduction"
      className="relative isolate flex min-h-[100svh] flex-col overflow-hidden pt-24 md:pt-28"
    >
      <HeroFilm src={film} />

      <Container className="flex flex-1 flex-col justify-end pb-7 md:pb-10">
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

      {/* Ledger — verified audience, stated flat. No cards and no
          icons: a number and what it is, the way a broadcast
          lower-third carries it. */}
      <Container className="pb-6 md:pb-8">
        <Reveal
          trigger="load"
          delay={1}
          y={16}
          className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 border-t border-[var(--color-line)] pt-5"
        >
          <dl className="flex w-full flex-col divide-y divide-[var(--color-line)] sm:w-auto sm:flex-row sm:gap-x-12 sm:divide-y-0 md:gap-x-16">
            {headline.map((metric) => (
              <div
                key={metric.label}
                className="flex items-baseline justify-between gap-6 py-3 sm:block sm:py-0"
              >
                <dt className="data sm:mb-2">{metric.label}</dt>
                <dd className="display tnum text-[1.5rem] leading-none sm:text-[clamp(1.75rem,2.6vw,2.375rem)]">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="hidden items-center gap-3 pb-1 md:flex">
            <span className="data-sm text-[var(--color-bone-mute)]">Scroll</span>
            <span
              aria-hidden="true"
              className="block h-10 w-px overflow-hidden bg-[var(--color-line-strong)]"
            >
              <span className="scroll-tick block h-3 w-px bg-[var(--color-sodium)]" />
            </span>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
