/**
 * The motion vocabulary — one file so every component moves on the
 * same curves.
 *
 * House rule: nothing overshoots. Every curve here decelerates into
 * rest, because the reference is a camera move (dolly, crane, rack
 * focus), not a spring. Springs are deliberately absent.
 */

/** The house curve — expo-out. Fast commit, long settle. */
export const CINE = [0.16, 1, 0.3, 1] as const;

/** Softer out — for small, frequent moves (hover, nudges). */
export const SOFT = [0.33, 1, 0.68, 1] as const;

/** Symmetrical — for things that travel both ways (open/close). */
export const INOUT = [0.65, 0, 0.35, 1] as const;

export const DUR = {
  tap: 0.18,
  fast: 0.32,
  base: 0.56,
  slow: 0.9,
  title: 1.0,
} as const;

/** Viewport trigger shared by every scroll reveal on the page. */
export const VIEWPORT = { once: true, margin: "0px 0px -12% 0px" } as const;
