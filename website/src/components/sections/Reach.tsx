import { Section } from "@/components/ui/Section";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";
import { ReachReel } from "@/components/media/ReachReel";
import { reachVideo, reachPoster } from "@/lib/assets";
import { site } from "@/content/site";
import { cn } from "@/lib/cn";

/**
 * Reach.
 *
 * This is the differentiator — plenty of people can shoot a property;
 * far fewer arrive with distribution attached. So the numbers get the
 * largest type on the page, and every figure that has a public source
 * links straight to it. Proof you can click is worth more than any
 * adjective.
 */
export function Reach() {
  const reel = reachVideo();
  const poster = reachPoster();

  const ledger = (
    <dl className="grid grid-cols-1 border-t border-[var(--color-line)] sm:grid-cols-2">
      {site.metrics.map((metric, i) => {
        const body = (
          <>
            <dd className="display tnum text-[clamp(3rem,6.5vw,5rem)] leading-none">
              <CountUp value={metric.value} />
            </dd>
            <dt className="mt-4">
              <span className="data flex items-baseline gap-2 text-[var(--color-bone)]">
                {metric.label}
                {metric.href && (
                  <span
                    aria-hidden="true"
                    className="text-[var(--color-bone-mute)] transition-[color,transform] duration-[var(--dur-base)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:text-[var(--color-sodium-text)]"
                  >
                    ↗
                  </span>
                )}
              </span>
              {metric.sub && (
                <span className="mt-2.5 block max-w-[34ch] text-[0.8125rem] leading-snug text-[var(--color-bone-soft)]">
                  {metric.sub}
                </span>
              )}
            </dt>
          </>
        );

        return (
          <Reveal
            key={metric.label}
            delay={i * 0.08}
            className={cn(
              "border-b border-[var(--color-line)]",
              i % 2 === 0 && "sm:border-r",
            )}
          >
            {metric.href ? (
              <a
                href={metric.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${metric.value} ${metric.label} — open the source account`}
                className="group block py-9 transition-colors duration-[var(--dur-base)] hover:bg-[var(--color-night)] sm:px-7 md:py-12"
              >
                {body}
              </a>
            ) : (
              <div className="py-9 sm:px-7 md:py-12">{body}</div>
            )}
          </Reveal>
        );
      })}
    </dl>
  );

  return (
    <Section id="reach" label="Reach">
      <SectionHead
        label="Reach"
        lines={[
          "An audience built",
          <em key="l2" className="display-italic text-[var(--color-sodium-text)]">
            from zero.
          </em>,
        ]}
        lead="Not borrowed, not bought. These are public accounts — every figure below that has a source links straight to it, so you can check the number before you read the next sentence."
        className="mb-14 md:mb-20"
      />

      {reel ? (
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] xl:gap-x-24">
          {/* Numbers first in source order — a screen reader should
              reach the proof before the atmosphere. */}
          <div className="lg:order-1">{ledger}</div>
          {/* The reel rides up into the lead's whitespace on wide
              screens, so it sits against the copy rather than starting
              level with the first row of numbers. */}
          <Reveal
            delay={0.1}
            className="order-first lg:order-2 lg:-mt-40 xl:-mt-52"
          >
            <ReachReel src={reel} poster={poster} caption={site.handle} />
          </Reveal>
        </div>
      ) : (
        ledger
      )}
    </Section>
  );
}
