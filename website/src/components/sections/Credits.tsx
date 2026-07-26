import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/motion/Reveal";
import { workItems } from "@/content/work";
import { site } from "@/content/site";

/**
 * Client credits, directly under the hero.
 *
 * Deliberately static. A scrolling logo rail is what a startup does
 * with three clients. Naming them once, flat, on a hairline is what a
 * production credit looks like, and this audience reads developer
 * names rather than logos.
 *
 * The band also carries the audience figures now, as one compressed
 * line. An earlier version put the full three-metric ledger here and it
 * was removed for good reason: restating the reach section's own block
 * one screen above it made the same proof read as padding. This is not
 * that. It is a single mono line in the credit voice, and it exists
 * because the metrics are the one claim on this page a competitor
 * cannot truthfully copy, and they otherwise sat 3.6 viewports below
 * the fold on the phone most of this audience arrives on. The reach
 * section still owns the scale and the source links; this is the line
 * that makes someone scroll far enough to reach them.
 */
export function Credits() {
  const developers = [...new Set(workItems.map((item) => item.developer))];
  const headline = site.metrics.filter((metric) => !metric.reachOnly);

  return (
    <section aria-label="Clients" className="relative z-1">
      <Container>
        <Reveal
          y={14}
          className="border-y border-[var(--color-line)] py-7 md:py-8"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
            <span className="data shrink-0">Campaigns produced for</span>
            <ul className="flex flex-wrap items-center gap-x-7 gap-y-2 sm:gap-x-10">
              {developers.map((developer) => (
                <li
                  key={developer}
                  className="display text-[clamp(1.125rem,2vw,1.5rem)] text-[var(--color-bone)]"
                >
                  {developer}
                </li>
              ))}
            </ul>
          </div>

          {/* Values bright, labels soft: at a glance the line reads as
              three numbers, and only then as three sentences.

              No separator glyphs. The line wraps at this size on a
              phone, and any inter-item mark either orphans onto the next
              line or hangs off the end of the previous one. Spacing
              groups it perfectly well on its own. */}
          <p className="data-line mt-6 flex flex-wrap items-baseline gap-x-7 gap-y-1.5 md:mt-7">
            {headline.map((metric) => (
              <span key={metric.label} className="flex items-baseline gap-2">
                <span className="tnum text-[var(--color-bone)]">
                  {metric.value}
                </span>
                <span>{metric.short ?? metric.label}</span>
              </span>
            ))}
          </p>
        </Reveal>
      </Container>
    </section>
  );
}
