import { Section } from "@/components/ui/Section";
import { Container } from "@/components/ui/Container";
import { SectionHead } from "@/components/ui/SectionHead";
import { Reveal } from "@/components/motion/Reveal";
import { Strip } from "@/components/work/Strip";
import { resolveWorkItems } from "@/lib/assets";

/**
 * Selected work.
 *
 * The head is set in the page's measure; the strip below it runs
 * full-bleed, because a filmstrip that stops at a container edge
 * stops being a filmstrip.
 */
export function Work() {
  const items = resolveWorkItems();
  const developers = new Set(items.map((item) => item.developer));

  return (
    <Section id="work" label="Selected work" bleed>
      <Container>
        <SectionHead
          label="Selected work"
          slate={`${items.length} campaigns · ${developers.size} developers · 9:16`}
          lines={[
            "Property, cut",
            <em key="l2" className="display-italic text-[var(--color-sodium-text)]">
              like cinema.
            </em>,
          ]}
          lead="Campaigns produced end to end for premium developers — concept and shoot direction through to the final grade. Every one of them is authored vertical, for the feed it was made to live in."
        />
        <Reveal delay={0.16} y={16} className="mt-8">
          {/* The affordance differs by input, so the instruction has to.
              Swapped in CSS rather than JS — it must be right in the
              server-rendered HTML, before any hydration. */}
          <p className="data-sm text-[var(--color-bone-mute)]">
            <span className="lg:hidden">
              Tap a frame for the full campaign
            </span>
            <span className="hidden lg:inline">
              Point at a frame to play it · open one for the full campaign
            </span>
          </p>
        </Reveal>
      </Container>

      <div className="mt-14 md:mt-20">
        <Strip items={items} />
      </div>
    </Section>
  );
}
