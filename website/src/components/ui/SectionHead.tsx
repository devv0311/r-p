import { MaskLines } from "@/components/motion/MaskLines";
import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/cn";

/**
 * Section masthead: a hairline, then the title.
 *
 * Two devices were cut from this component. First the right-hand spec
 * line ("4 campaigns · 3 developers · 9:16") — counting everything on
 * the page read as inventory. Then the small uppercase section label
 * that sat above every heading.
 *
 * The label went because an eyebrow over every single section is the
 * clearest tell of a templated page: it produces the same rhythm five
 * times and makes the eye stop before it reaches the actual headline.
 * These headings already name their own section ("An audience built
 * from zero" is unmistakably the reach section), and the nav labels
 * them a second time. The hairline alone is enough structure.
 */
export function SectionHead({
  lines,
  lead,
  className,
}: {
  /** Authored heading lines (film-title rise). */
  lines: React.ReactNode[];
  lead?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative", className)}>
      <Reveal y={16} className="mb-9 md:mb-11">
        <div className="border-t border-[var(--color-line)]" />
      </Reveal>

      <MaskLines
        as="h2"
        lines={lines}
        className="display text-[clamp(2.5rem,6.5vw,5.25rem)]"
      />

      {lead && (
        <Reveal delay={0.12} y={20}>
          <p className="mt-7 max-w-[46ch] text-pretty text-[clamp(1rem,1.15vw,1.1875rem)] leading-[1.7] text-[var(--color-bone-soft)]">
            {lead}
          </p>
        </Reveal>
      )}
    </header>
  );
}
