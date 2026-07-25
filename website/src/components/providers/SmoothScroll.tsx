"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { setLenis } from "@/lib/smooth-scroll";

/**
 * Smooth scroll (Lenis) + in-page anchor routing.
 *
 * Lenis is the transport for the whole motion system: every
 * scroll-linked effect on the page reads from the same eased
 * scroll position, so the strip, the reveals and the header all
 * move on one timebase instead of three.
 *
 * Three things it must never break:
 *  - prefers-reduced-motion → Lenis is not constructed at all and
 *    the browser keeps native scrolling (globals.css restores
 *    `scroll-behavior`).
 *  - Anchor links (#work, #contact, "back to top") → intercepted
 *    and handed to lenis.scrollTo so the header offset is honoured.
 *  - Deep links (/#contact on first paint) → resolved after mount.
 */
export function SmoothScroll() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let raf = 0;

    /** Header height + breathing room, matching scroll-padding-top. */
    const offset = () => (window.innerWidth >= 768 ? -96 : -76);

    const start = () => {
      if (lenis) return;
      lenis = new Lenis({
        // Long duration + expo-out easing = the dolly move. Anything
        // faster reads as a normal scroll with lag.
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        // Touch keeps native scrolling: hijacking it on mobile costs
        // more in feel than it gains.
        smoothWheel: true,
        touchMultiplier: 1.6,
      });
      setLenis(lenis);
      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      lenis = null;
      setLenis(null);
      // Whoever locked scroll may not get a chance to unlock it.
      document.documentElement.style.overflow = "";
    };

    if (!media.matches) start();

    const onPreferenceChange = () => (media.matches ? stop() : start());
    media.addEventListener("change", onPreferenceChange);

    /* --- Anchors ------------------------------------------------ */
    const scrollToHash = (hash: string, immediate = false) => {
      const target = document.querySelector(hash);
      if (!target) return false;
      if (lenis) {
        lenis.scrollTo(target as HTMLElement, {
          offset: offset(),
          duration: immediate ? 0 : 1.4,
        });
      } else {
        target.scrollIntoView({
          behavior: immediate || media.matches ? "auto" : "smooth",
          block: "start",
        });
      }
      return true;
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const link = (event.target as HTMLElement | null)?.closest("a");
      if (!link) return;

      const href = link.getAttribute("href");
      if (!href?.startsWith("#") || href === "#") return;
      // Never swallow a link that opens elsewhere.
      if (link.target && link.target !== "_self") return;

      if (scrollToHash(href)) {
        event.preventDefault();
        history.pushState(null, "", href);
      }
    };

    document.addEventListener("click", onClick);

    // Deep link on load — wait a frame so layout has settled.
    if (window.location.hash) {
      const hash = window.location.hash;
      requestAnimationFrame(() => scrollToHash(hash, true));
    }

    return () => {
      media.removeEventListener("change", onPreferenceChange);
      document.removeEventListener("click", onClick);
      stop();
    };
  }, []);

  return null;
}
