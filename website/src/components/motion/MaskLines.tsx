"use client";

import { motion, type Variants } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { CINE, DUR, VIEWPORT } from "./ease";

type Props = {
  /** Each entry is one typeset line. Lines are authored, not measured. */
  lines: React.ReactNode[];
  /** "load" for the opening title, "view" for section headings. */
  trigger?: "load" | "view";
  delay?: number;
  /** Seconds between consecutive lines. */
  stagger?: number;
  className?: string;
  as?: "h1" | "h2" | "p";
};

const lineVariants: Variants = {
  hidden: { y: "115%" },
  visible: { y: "0%" },
};

const fadeVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

/**
 * The film-title device: each line rises out from behind a clipping
 * edge, the way a title card is pushed on. This is the one gesture
 * the page repeats, so it reads as the site's signature rather than
 * as an effect.
 *
 * Lines are passed in explicitly rather than split from a string —
 * measuring and re-splitting text on resize causes layout thrash and
 * fragments the text for screen readers. Authored breaks also let the
 * type be set properly.
 *
 * Reduced motion: no rise and no clipping — the lines just fade.
 */
export function MaskLines({
  lines,
  trigger = "view",
  delay = 0,
  stagger = 0.09,
  className,
  as = "h2",
}: Props) {
  const reduce = usePrefersReducedMotion();
  const Component = motion[as];

  // One prop set, chosen once — load-triggered animates on mount,
  // view-triggered waits for the viewport.
  const trigProps =
    trigger === "load"
      ? { animate: "visible" as const }
      : { whileInView: "visible" as const, viewport: VIEWPORT };

  if (reduce) {
    return (
      <Component
        data-anim=""
        className={className}
        initial="hidden"
        {...trigProps}
        variants={fadeVariants}
        transition={{ duration: DUR.base, ease: CINE }}
      >
        {lines.map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))}
      </Component>
    );
  }

  return (
    <Component className={className} initial="hidden" {...trigProps}>
      {lines.map((line, i) => (
        <span key={i} className="mask">
          <motion.span
            data-anim=""
            className="block will-change-transform"
            variants={lineVariants}
            transition={{
              duration: DUR.title,
              ease: CINE,
              delay: delay + i * stagger,
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Component>
  );
}
