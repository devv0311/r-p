import { Section } from "@/components/ui/Section";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";
import { Button } from "@/components/ui/Button";
import { PortraitFrame } from "@/components/media/PortraitFrame";
import { site } from "@/content/site";
import { portraitImage, resumeHref } from "@/lib/assets";

/**
 * Profile.
 *
 * An editorial spread: the story in the display voice, then a ledger
 * of checkable facts. Relocation lives here — one fact among facts,
 * never the identity.
 *
 * The sales figure is the one number outside the Reach section that
 * counts up, because for this audience it is the whole argument: a
 * creator who has actually sold property understands what makes a
 * buyer move.
 */
export function Profile() {
  const portrait = portraitImage();
  const resume = resumeHref();
  const [lede, ...rest] = site.about.paragraphs;

  const story = (
    <>
      <div className="flex max-w-[54ch] flex-col gap-5">
        {/* Bodoni's ascenders and descenders are long; at paragraph
            length it needs far more leading than the display default,
            and a shorter measure so it stays a statement rather than
            becoming body copy. */}
        <p className="display max-w-[30ch] text-pretty text-[clamp(1.3rem,2vw,1.75rem)] leading-[1.5]">
          {lede}
        </p>
        {rest.map((paragraph, i) => (
          <p
            key={i}
            className="text-pretty text-[clamp(1rem,1.15vw,1.125rem)] leading-[1.75] text-[var(--color-bone-soft)]"
          >
            {paragraph}
          </p>
        ))}
      </div>

      {resume && (
        <div className="mt-10">
          <Button
            href={resume}
            target="_blank"
            rel="noopener noreferrer"
            variant="ghost"
            withArrow
          >
            Download résumé
          </Button>
        </div>
      )}
    </>
  );

  return (
    <Section id="profile" label="Profile">
      <SectionHead
        label="Profile"
        slate="Gurugram → Dubai"
        lines={["From real estate", "floors to the lens."]}
        className="mb-14 md:mb-20"
      />

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14">
        {portrait && (
          <Reveal className="lg:col-span-5">
            <PortraitFrame src={portrait} />
          </Reveal>
        )}
        <Reveal
          delay={0.1}
          className={portrait ? "lg:col-span-7" : "lg:col-span-8"}
        >
          {story}
        </Reveal>
      </div>

      {/* Fact ledger — everything here is checkable against the CV. */}
      <Reveal delay={0.06} className="mt-16 md:mt-20">
        <dl className="grid grid-cols-1 gap-x-10 border-t border-[var(--color-line)] sm:grid-cols-2 lg:grid-cols-3">
          {site.about.facts.map((fact) => {
            // "₹21Cr+ in property" → the figure counts up, the unit
            // stays put. Split from the data so the copy stays the
            // single source of truth.
            const isFigure = fact.label === "Sales delivered";
            const spaceAt = fact.value.indexOf(" ");
            const figure =
              isFigure && spaceAt > 0
                ? fact.value.slice(0, spaceAt)
                : fact.value;
            const unit =
              isFigure && spaceAt > 0 ? fact.value.slice(spaceAt + 1) : null;

            return (
              <div
                key={fact.label}
                className="flex flex-col gap-2.5 border-b border-[var(--color-line)] py-6"
              >
                <dt className="data">{fact.label}</dt>
                <dd className="text-pretty text-[1.0625rem] leading-[1.5] text-[var(--color-bone)]">
                  {unit ? (
                    <>
                      <span className="display tnum text-[1.75rem]">
                        <CountUp value={figure} />
                      </span>
                      <span className="ml-2 text-[var(--color-bone-soft)]">
                        {unit}
                      </span>
                    </>
                  ) : (
                    fact.value
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </Reveal>
    </Section>
  );
}
