import { Container } from "./Container";
import { cn } from "@/lib/cn";

/**
 * Section shell — owns the vertical rhythm so no section sets its own
 * padding (the fastest way to lose a grid is to let each block
 * negotiate its own spacing).
 *
 * `bleed` opts out of the Container for full-width children like the
 * filmstrip, while keeping the rhythm.
 */
export function Section({
  id,
  label,
  bleed = false,
  className,
  children,
}: {
  id: string;
  /** Accessible name for the landmark. */
  label: string;
  bleed?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const inner = bleed ? (
    <>{children}</>
  ) : (
    <Container>{children}</Container>
  );

  return (
    <section
      id={id}
      aria-label={label}
      className={cn(
        "relative z-1 py-[var(--spacing-section)] md:py-[var(--spacing-section-lg)]",
        className,
      )}
    >
      {inner}
    </section>
  );
}
