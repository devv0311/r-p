import { Section } from "@/components/ui/Section";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";
import { Button } from "@/components/ui/Button";
import { PortraitFrame } from "@/components/media/PortraitFrame";
import { site } from "@/content/site";
import { portraitImage, resumeHref } from "@/lib/assets";
import { cn } from "@/lib/cn";

/**
 * Profile.
 *
 * The spread used to run story-beside-portrait with the fact ledger
 * dropped in a full-width band far below. That left two dead zones: a
 * tall empty rectangle beside the portrait, because the story is much
 * shorter than a 4:5 frame, and a wide empty margin to the right of a
 * narrow text column.
 *
 * Now the right column carries the whole profile. The story runs across
 * the column instead of down it (the two body paragraphs sit side by
 * side from `sm` up), and the fact ledger is pushed to the bottom of
 * the same column with `mt-auto`, so it fills the space the portrait
 * was standing next to and the two columns finish level.
 *
 * The sales figure is the one number outside the reach section that
 * counts up, because for this audience it is the whole argument: a
 * creator who has actually sold property knows what moves a buyer.
 */
export function Profile() {
  const portrait = portraitImage();
  const resume = resumeHref();
  const [lede, ...rest] = site.about.paragraphs;
  const facts = site.about.facts;

  return (
    <Section id="profile" label="Profile">
      <SectionHead
        lines={["From real estate", "floors to the lens."]}
        className="mb-14 md:mb-20"
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        {portrait && (
          <Reveal className="lg:col-span-5">
            <PortraitFrame src={portrait} />
          </Reveal>
        )}

        <Reveal
          delay={0.1}
          className={cn(
            "flex flex-col",
            portrait ? "lg:col-span-7" : "lg:col-span-9",
          )}
        >
          {/* Lede. A display face at paragraph length wants more leading
              than the display default and a measure short enough that it
              stays a statement rather than becoming body copy. */}
          <p className="display max-w-[30ch] text-pretty text-[clamp(1.4rem,2.2vw,2rem)] leading-[1.4]">
            {lede}
          </p>

          {/* The remaining story runs across the column, not down it. */}
          <div className="mt-7 grid gap-5 sm:grid-cols-2 sm:gap-x-10">
            {rest.map((paragraph, i) => (
              <p
                key={i}
                className="text-pretty text-[clamp(0.9375rem,1.05vw,1.0625rem)] leading-[1.75] text-[var(--color-bone-soft)]"
              >
                {paragraph}
              </p>
            ))}
          </div>

          {resume && (
            <div className="mt-9">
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

          {/* Fact ledger, everything checkable against the CV. `mt-auto`
              drops it to the foot of the column so it occupies the space
              beside the lower half of the portrait. */}
          <dl className="mt-auto grid grid-cols-1 gap-x-10 border-t border-[var(--color-line)] pt-1 sm:grid-cols-2">
            {facts.map((fact, i) => {
              // "₹21Cr+ in property": the figure counts up, the unit
              // stays put. Split from the data so the copy remains the
              // single source of truth.
              const isFigure = fact.label === "Sales delivered";
              const spaceAt = fact.value.indexOf(" ");
              const figure =
                isFigure && spaceAt > 0 ? fact.value.slice(0, spaceAt) : null;
              const unit =
                isFigure && spaceAt > 0 ? fact.value.slice(spaceAt + 1) : null;

              // An odd count would leave a hole in the last row, so the
              // final fact spans the full width instead.
              const isLast = i === facts.length - 1;
              const spans = isLast && facts.length % 2 === 1;

              return (
                <div
                  key={fact.label}
                  className={cn(
                    "flex flex-col gap-2 border-b border-[var(--color-line)] py-5",
                    spans && "sm:col-span-2",
                  )}
                >
                  <dt className="data">{fact.label}</dt>
                  <dd className="text-pretty text-[1rem] leading-[1.5] text-[var(--color-bone)]">
                    {figure && unit ? (
                      <>
                        <span className="display tnum text-[1.625rem]">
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
      </div>
    </Section>
  );
}
