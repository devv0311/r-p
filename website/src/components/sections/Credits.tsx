import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/motion/Reveal";
import { workItems } from "@/content/work";

/**
 * Credits bar — the developers whose campaigns are in the strip below.
 *
 * Deliberately static. A scrolling logo rail is what a startup does
 * with three clients; naming them once, flat, on a hairline, is what a
 * production credit looks like — and this audience reads developer
 * names, not logos.
 */
export function Credits() {
  const developers = [...new Set(workItems.map((item) => item.developer))];

  return (
    <div className="relative z-1">
      <Container>
        <Reveal
          y={14}
          className="flex flex-col gap-4 border-y border-[var(--color-line)] py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-10"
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
      </Container>
    </div>
  );
}
