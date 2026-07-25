import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/motion/Reveal";
import { site } from "@/content/site";
import { workItems } from "@/content/work";

/**
 * Proof bar: the audience, then the clients, directly under the hero.
 *
 * Both halves used to sit elsewhere. The metrics closed the hero as a
 * ledger, which made the opening a six-element stack instead of a
 * single moment; the client names sat alone in a thin strip that did
 * not earn its own band. Together they read as one piece of evidence
 * placed exactly where a sceptical reader looks after the headline:
 * how big is the audience, and who has actually paid for this.
 *
 * Deliberately static. A scrolling logo rail is what a startup does
 * with three clients. Naming them once, flat, on a hairline is what a
 * production credit looks like, and this audience reads developer
 * names rather than logos.
 */
export function ProofBar() {
  const headline = site.metrics.filter((metric) => !metric.reachOnly);
  const developers = [...new Set(workItems.map((item) => item.developer))];

  return (
    <section aria-label="Audience and clients" className="relative z-1">
      <Container>
        <div className="border-y border-[var(--color-line)]">
          <Reveal
            y={14}
            className="grid grid-cols-2 gap-y-8 py-9 md:grid-cols-3 md:gap-x-10 md:py-11"
          >
            {headline.map((metric) => (
              <div key={metric.label} className="flex flex-col gap-2.5">
                <span className="display tnum text-[clamp(2rem,4vw,3.25rem)] leading-none">
                  {metric.value}
                </span>
                <span className="data">{metric.label}</span>
              </div>
            ))}
          </Reveal>

          <Reveal
            y={14}
            delay={0.08}
            className="flex flex-col gap-4 border-t border-[var(--color-line)] py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-10"
          >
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
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
