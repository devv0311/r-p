import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/motion/Reveal";
import { workItems } from "@/content/work";

/**
 * Client credits, directly under the hero.
 *
 * This band briefly also carried the three headline metrics, moved out
 * of the hero to keep the opening to four elements. They have gone back
 * to living only in the reach section, which is their dedicated place:
 * stating them twice within one screen of each other made the same
 * proof read as padding, and the reach section gives them the scale and
 * the source links they deserve.
 *
 * Deliberately static. A scrolling logo rail is what a startup does
 * with three clients. Naming them once, flat, on a hairline is what a
 * production credit looks like, and this audience reads developer
 * names rather than logos.
 */
export function Credits() {
  const developers = [...new Set(workItems.map((item) => item.developer))];

  return (
    <section aria-label="Clients" className="relative z-1">
      <Container>
        <Reveal
          y={14}
          className="flex flex-col gap-4 border-y border-[var(--color-line)] py-7 sm:flex-row sm:items-center sm:justify-between sm:gap-10 md:py-8"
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
    </section>
  );
}
