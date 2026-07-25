import { MaskLines } from "@/components/motion/MaskLines";
import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/cn";

/**
 * Section masthead.
 *
 * The right-hand marker is a *slate line* — the kind of spec a camera
 * assistant writes on a clapperboard — not a decorative 01/02/03.
 * It always states something true and checkable about the section
 * below it (how many campaigns, what aspect ratio, how many sources),
 * so the structure carries information instead of ornament.
 */
export function SectionHead({
  label,
  slate,
  lines,
  lead,
  className,
}: {
  /** Section name, in the data voice. */
  label: string;
  /** True spec for this section — counts, formats, routes. */
  slate?: string;
  /** Authored heading lines (film-title rise). */
  lines: React.ReactNode[];
  lead?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative", className)}>
      <Reveal y={16} className="mb-8 md:mb-10">
        {/* Stacks on narrow screens — a slate line that wraps mid-spec
            reads as broken rather than as data. */}
        <div className="flex flex-col gap-1.5 border-t border-[var(--color-line)] pt-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
          <span className="data text-[var(--color-sodium-text)]">{label}</span>
          {slate && (
            <span className="data-sm tnum text-[var(--color-bone-mute)]">
              {slate}
            </span>
          )}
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
