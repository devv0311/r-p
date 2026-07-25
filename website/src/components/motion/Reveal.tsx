"use client";

import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { CINE, DUR, VIEWPORT } from "./ease";

type Props = {
  /** Stagger within a group, in seconds. */
  delay?: number;
  /** Travel distance in px. Larger blocks move further. */
  y?: number;
  /** "view" waits for the viewport; "load" runs in the opening sequence. */
  trigger?: "view" | "load";
  duration?: number;
  className?: string;
  children: React.ReactNode;
  as?: "div" | "li" | "section" | "figure" | "p" | "ul" | "dl";
};

/**
 * Scroll-into-view entrance. One reveal used everywhere, so the page
 * enters with a single consistent gesture instead of a dozen competing
 * ones.
 *
 * Reduced motion: fade only, no travel — the sequencing stays legible
 * without anything moving across the screen.
 */
export function Reveal({
  delay = 0,
  y = 28,
  trigger = "view",
  duration,
  className,
  children,
  as = "div",
}: Props) {
  const reduce = usePrefersReducedMotion();
  const Component = motion[as];

  const target = { opacity: 1, y: 0 };
  const trigProps =
    trigger === "load"
      ? { animate: target }
      : { whileInView: target, viewport: VIEWPORT };

  return (
    <Component
      // Marks anything Motion renders in a hidden initial state, so the
      // <noscript> rule in layout.tsx can reveal it when JS never runs.
      data-anim=""
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : y }}
      {...trigProps}
      transition={{
        duration: duration ?? (reduce ? DUR.fast : DUR.slow),
        ease: CINE,
        delay: reduce ? 0 : delay,
      }}
    >
      {children}
    </Component>
  );
}
