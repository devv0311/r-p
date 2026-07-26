"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { Wordmark } from "./Wordmark";
import { List, X } from "@phosphor-icons/react/dist/ssr";
import { SocialIcon, ICON_WEIGHT } from "./SocialIcon";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { CINE, DUR } from "@/components/motion/ease";
import { lockScroll } from "@/lib/smooth-scroll";
import { site } from "@/content/site";
import { cn } from "@/lib/cn";

/**
 * Masthead.
 *
 * Two behaviours, both quiet:
 *  - Past the opening frame it settles — the bar tightens and a dark
 *    scrim fades under it. It never hides or re-appears on scroll
 *    direction; a masthead that moves competes with the work.
 *  - A scroll-spy marks the section you're in with a sodium dot, so
 *    the nav reports position instead of just offering links.
 */
export function Header() {
  const [settled, setSettled] = useState(false);
  const [active, setActive] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState(false);
  const reduce = usePrefersReducedMotion();
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    setSettled(latest > 80);
  });

  /* Scroll-spy. rootMargin pins the "current" band to the upper
     third of the viewport so a section counts once it's genuinely
     the thing you're reading. */
  useEffect(() => {
    const ids = site.nav.map((item) => item.href.slice(1));
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  /* The menu is a full-screen layer — the page beneath it must not
     scroll, and Escape must always close it. */
  useEffect(() => {
    lockScroll(menuOpen);
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => () => lockScroll(false), []);

  return (
    <>
      <motion.header
        data-anim=""
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DUR.slow, ease: CINE, delay: 0.1 }}
        className="fixed inset-x-0 top-0 z-100"
      >
        {/* Scrim — fades in rather than snapping, so the bar arrives
            with the same weight as everything else. */}
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 border-b transition-[opacity,background-color,border-color] duration-[var(--dur-base)]",
            settled
              ? "border-[var(--color-line)] bg-[rgba(7,8,11,0.72)] backdrop-blur-xl"
              : "border-transparent bg-transparent",
          )}
        />

        <Container>
          <div
            className={cn(
              "relative flex items-center justify-between gap-6 transition-[padding] duration-[var(--dur-base)] ease-[var(--ease-cine)]",
              // The masthead carries a 52px mark, so padding is what keeps
              // the bar under the 80px ceiling: 52 + 2x14 = 80 at rest,
              // 52 + 2x10 = 72 once it settles.
              settled ? "py-2 md:py-2.5" : "py-3 md:py-3.5",
            )}
          >
            <Wordmark showHandle={!settled} />

            <nav aria-label="Sections" className="hidden md:block">
              <ul className="flex items-center gap-8">
                {site.nav.map((item) => {
                  const id = item.href.slice(1);
                  const isActive = active === id;
                  return (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        aria-current={isActive ? "true" : undefined}
                        className={cn(
                          "link-draw data relative py-1 transition-colors duration-[var(--dur-base)] hover:text-[var(--color-bone)]",
                          isActive
                            ? "text-[var(--color-bone)]"
                            : "text-[var(--color-bone-soft)]",
                        )}
                      >
                        {item.label}
                        <AnimatePresence>
                          {isActive && (
                            <motion.span
                              aria-hidden="true"
                              layoutId="nav-dot"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: DUR.fast, ease: CINE }}
                              className="absolute -left-3 top-1/2 h-1 w-1 -translate-y-1/2 rounded-[var(--radius-pill)] bg-[var(--color-sodium)]"
                            />
                          )}
                        </AnimatePresence>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              /* `min-h-11` is the 44px floor. The row is already 52px
                 tall because of the mark, so the target grows into space
                 the bar had anyway and nothing shifts. `-mr-1` pulls the
                 widened box back off the gutter so the glyph stays
                 optically aligned with the container edge. */
              className="data -mr-1 flex min-h-11 items-center gap-2.5 pl-3 pr-1 text-[var(--color-bone)] md:hidden"
            >
              Menu
              <List size={18} weight={ICON_WEIGHT} aria-hidden />
            </button>
          </div>
        </Container>
      </motion.header>

      <MobileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        active={active}
      />
    </>
  );
}

function MobileMenu({
  open,
  onClose,
  active,
}: {
  open: boolean;
  onClose: () => void;
  active: string;
}) {
  const reduce = usePrefersReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DUR.base, ease: CINE }}
          className="fixed inset-0 z-100 bg-[var(--color-void)] md:hidden"
        >
          <div className="horizon" />
          <Container className="relative flex h-full flex-col">
            <div className="flex items-center justify-between py-5">
              <Wordmark showHandle={false} />
              <button
                type="button"
                onClick={onClose}
                className="data -mr-1 flex min-h-11 items-center gap-2.5 pl-3 pr-1 text-[var(--color-bone)]"
              >
                Close
                <X size={18} weight={ICON_WEIGHT} aria-hidden />
              </button>
            </div>

            <nav aria-label="Sections" className="flex flex-1 items-center">
              <ul className="w-full">
                {site.nav.map((item, i) => (
                  <motion.li
                    key={item.href}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: DUR.slow,
                      ease: CINE,
                      delay: reduce ? 0 : 0.08 + i * 0.06,
                    }}
                    className="border-t border-[var(--color-line)] last:border-b"
                  >
                    <a
                      href={item.href}
                      onClick={onClose}
                      className="flex items-baseline justify-between gap-4 py-5"
                    >
                      <span className="display text-[2.25rem]">
                        {item.label}
                      </span>
                      {active === item.href.slice(1) && (
                        <span className="data-sm text-[var(--color-sodium-text)]">
                          Here
                        </span>
                      )}
                    </a>
                  </motion.li>
                ))}
              </ul>
            </nav>

            {/* The conversion action, in the only navigation a phone
                visitor ever sees. The overlay used to offer five section
                links and three social icons and no way to actually get in
                touch — the one thing the site exists to make happen was
                the one thing the menu left out. */}
            <Button
              href={site.cta.primary.href}
              variant="primary"
              withArrow
              onClick={onClose}
              className="mb-8 w-full"
            >
              {site.cta.primary.label}
            </Button>

            <div className="flex items-center gap-3 pb-8">
              {site.socials.map((social) => (
                <a
                  key={social.platform}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--color-bone-soft)]"
                >
                  <SocialIcon platform={social.platform} />
                </a>
              ))}
            </div>
          </Container>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
