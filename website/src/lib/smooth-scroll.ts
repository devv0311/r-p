import type Lenis from "lenis";

/**
 * Module-scoped handle on the live Lenis instance.
 *
 * Anything that opens a full-screen layer (the menu, the theater) has
 * to freeze the page underneath it. Lenis drives scroll itself, so
 * `overflow: hidden` alone will not stop it — the instance has to be
 * told. This keeps that handle in one place instead of threading a
 * context through the whole tree for two call sites.
 */
let instance: Lenis | null = null;

export const setLenis = (next: Lenis | null) => {
  instance = next;
};

/** Internal. `lockScroll` is the only supported way to reach it. */
const getLenis = () => instance;

/** Freeze/unfreeze page scroll, with or without Lenis running. */
export function lockScroll(locked: boolean) {
  if (typeof document === "undefined") return;
  const lenis = getLenis();
  if (locked) {
    lenis?.stop();
    document.documentElement.style.overflow = "hidden";
  } else {
    lenis?.start();
    document.documentElement.style.overflow = "";
  }
}
