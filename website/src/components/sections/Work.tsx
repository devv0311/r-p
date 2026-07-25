import { Section } from "@/components/ui/Section";
import { Container } from "@/components/ui/Container";
import { SectionHead } from "@/components/ui/SectionHead";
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

  return (
    <Section id="work" label="Selected work" bleed>
      <Container>
        <SectionHead
          label="Selected work"
          lines={[
            "Property, cut",
            <em key="l2" className="display-italic text-[var(--color-sodium-text)]">
              like cinema.
            </em>,
          ]}
          lead="Campaigns produced end to end for premium developers — concept and shoot direction through to the final grade. Every one of them is authored vertical, for the feed it was made to live in."
        />
      </Container>

      <div className="mt-14 md:mt-20">
        <Strip items={items} />
      </div>
    </Section>
  );
}
