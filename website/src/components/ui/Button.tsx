import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { ICON_WEIGHT } from "@/components/chrome/SocialIcon";
import { cn } from "@/lib/cn";

type Props = {
  variant?: "primary" | "ghost";
  withArrow?: boolean;
  className?: string;
  children: React.ReactNode;
  /** Present → renders an <a>. Absent → renders a <button>. */
  href?: string;
  target?: string;
  rel?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  /** Also fires on the link shape — the mobile menu closes behind its CTA. */
  onClick?: () => void;
};

const shell =
  "group relative isolate inline-flex items-center justify-center gap-3 overflow-hidden rounded-[var(--radius-md)] px-8 py-4 font-[family-name:var(--font-mono)] text-[0.6875rem] font-medium uppercase tracking-[0.2em] transition-colors duration-[var(--dur-base)] disabled:pointer-events-none disabled:opacity-55";

/**
 * The one control on the page. Its micro-interaction is a light wipe:
 * a panel rises from the bottom edge on the house curve and the label
 * inverts against it — the title-card gesture, at button scale.
 * Nothing scales and nothing bounces.
 *
 * The prop list is explicit rather than extending the full DOM props.
 * Two call shapes exist (link and submit) and naming them keeps the
 * element choice readable at the call site.
 */
export function Button({
  variant = "primary",
  withArrow = false,
  className,
  children,
  href,
  target,
  rel,
  type = "button",
  disabled,
  onClick,
}: Props) {
  const isPrimary = variant === "primary";

  const classes = cn(
    shell,
    isPrimary
      ? "bg-[var(--color-bone)] text-[var(--color-void)]"
      : "border border-[var(--color-line-strong)] text-[var(--color-bone)] hover:border-[var(--color-bone)] hover:text-[var(--color-void)] focus-visible:border-[var(--color-bone)] focus-visible:text-[var(--color-void)]",
    className,
  );

  const inner = (
    <>
      {/* The wipe. Sodium under a bone button, bone under a ghost — in
          both cases the surface gets warmer, not brighter. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 -z-1 origin-bottom scale-y-0 transition-transform duration-[var(--dur-base)] ease-[var(--ease-cine)]",
          "group-hover:scale-y-100 group-focus-visible:scale-y-100",
          isPrimary ? "bg-[var(--color-sodium)]" : "bg-[var(--color-bone)]",
        )}
      />
      <span className="relative">{children}</span>
      {withArrow && (
        <ArrowRight
          size={15}
          weight={ICON_WEIGHT}
          aria-hidden
          className="relative transition-transform duration-[var(--dur-base)] ease-[var(--ease-cine)] group-hover:translate-x-1 group-focus-visible:translate-x-1"
        />
      )}
    </>
  );

  if (href !== undefined) {
    return (
      <a
        href={href}
        target={target}
        rel={rel}
        onClick={onClick}
        className={classes}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={classes}
    >
      {inner}
    </button>
  );
}
