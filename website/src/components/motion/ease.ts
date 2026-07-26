/**
 * The motion vocabulary. One file, so every component moves on the
 * same curve and the same clock.
 *
 * House rule: nothing overshoots. The curve decelerates into rest,
 * because the reference is a camera move (dolly, crane, rack focus),
 * not a spring. Springs are deliberately absent.
 */

/** The house curve: expo-out. Fast commit, long settle. */
export const CINE = [0.16, 1, 0.3, 1] as const;

/** Durations in seconds. Every animated value picks one of these. */
export const DUR = {
  /** Hovers and small state flips. */
  fast: 0.32,
  /** The default: wipes, crossfades, colour changes. */
  base: 0.56,
  /** Scroll reveals, and anything travelling a visible distance. */
  slow: 0.9,
  /** The masked title rise. */
  title: 1.0,
} as const;

/** Viewport trigger shared by every scroll reveal on the page. */
export const VIEWPORT = { once: true, margin: "0px 0px -12% 0px" } as const;
