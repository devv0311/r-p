"use client";

import { useEffect, useRef } from "react";
import { useInView } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { animate } from "motion";
import { CINE } from "./ease";

/** "₹21Cr+" → { prefix: "₹", num: 21, suffix: "Cr+", decimals: 0 } */
function parse(value: string) {
  const match = value.match(/^(\D*?)([\d.]+)(.*)$/);
  if (!match) return null;
  const [, prefix, digits, suffix] = match;
  const num = parseFloat(digits);
  if (!Number.isFinite(num)) return null;
  const dot = digits.indexOf(".");
  return {
    prefix,
    num,
    suffix,
    decimals: dot === -1 ? 0 : digits.length - dot - 1,
  };
}

/**
 * Count-up on scroll-into-view.
 *
 * The finished value is what renders on the server, so search engines
 * and no-JS visitors always read the real number; the animation only
 * takes over after mount. It writes `textContent` directly rather than
 * going through state — this runs at 60fps and has no business causing
 * React renders. Tabular numerals keep the width fixed so nothing
 * around it reflows while the digits climb.
 *
 * Reduced motion, or a number too small to read as a count (under 10),
 * simply shows the final value.
 */
export function CountUp({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -20% 0px" });
  const reduce = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduce) return;

    const parsed = parse(value);
    if (!parsed || parsed.num < 10) return;

    const { prefix, num, suffix, decimals } = parsed;
    const format = (n: number) => prefix + n.toFixed(decimals) + suffix;

    el.textContent = format(0);
    const controls = animate(0, num, {
      duration: 1.9,
      ease: CINE,
      onUpdate: (latest) => {
        el.textContent = format(latest);
      },
      onComplete: () => {
        el.textContent = value;
      },
    });

    return () => {
      controls.stop();
      el.textContent = value;
    };
  }, [inView, reduce, value]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}
