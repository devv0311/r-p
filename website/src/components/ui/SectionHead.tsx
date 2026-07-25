import { MaskLines } from "@/components/motion/MaskLines";
import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/cn";

/**
 * Section masthead: a rule, the section name, then the title.
 *
 * There used to be a right-hand "slate line" carrying a spec for each
 * section ("4 campaigns · 3 developers · 9:16"). It was cut — stating
 * the count of everything on the page read as inventory, and it made
 * the eye stop before it reached the heading.
 */
export function SectionHead({
  label,
  lines,
  lead,
  className,
}: {
  /** Section name, in the data voice. */
  label: string;
  /** Authored heading lines (film-title rise). */
  lines: React.ReactNode[];
  lead?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative", className)}>
      <Reveal y={16} className="mb-8 md:mb-10">
        <div className="border-t border-[var(--color-line)] pt-4">
          <span className="data text-[var(--color-sodium-text)]">{label}</span>
        </div>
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
