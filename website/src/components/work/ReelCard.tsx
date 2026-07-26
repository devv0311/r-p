"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Play } from "@phosphor-icons/react/dist/ssr";
import {
  useClientValue,
  useMediaQuery,
  usePrefersReducedMotion,
} from "@/lib/useMediaQuery";
import type { ResolvedWorkItem } from "@/lib/assets";
import { CINE, DUR } from "@/components/motion/ease";
import { cn } from "@/lib/cn";

/**
 * One frame of the strip.
 *
 * Rest → active is a crossfade, not a swap: the branded cover dissolves
 * as the campaign's own reel comes up underneath it, the frame lifts a
 * few pixels, and a sodium rule draws across the base. The reel is the
 * proof, so it should feel like the footage was always running and the
 * cover simply lifted off it.
 *
 * What counts as "active" depends on what the visitor has. With a
 * pointer it is hover or focus. Without one it is being in view — a
 * phone has no hover event, so gating the footage on one meant the
 * majority of this audience scrolled past the entire portfolio and saw
 * four still covers. The cards are the argument; they cannot be the one
 * thing a phone never gets.
 *
 * Nothing is fetched until a card is actually activated (`preload="none"`
 * plus a late `src`), so the section still costs four images on load and
 * no video at all. What plays is the preview cut where one exists —
 * ~200KB rather than the 8–12MB film, which is what makes arming on
 * scroll defensible on a mobile connection at all. Save-Data and the
 * slow-connection tiers opt out entirely and keep the covers.
 */
export function ReelCard({
  item,
  index,
  onOpen,
  dimmed,
  onActiveChange,
  size = "rail",
}: {
  item: ResolvedWorkItem;
  index: number;
  onOpen: () => void;
  dimmed: boolean;
  onActiveChange: (active: boolean) => void;
  /**
   * "strip" sizes from the viewport *height* (9:16 of 68svh) so the
   * frames fill a pinned screen and the track is always wider than the
   * viewport. "rail" sizes from width, for the mobile snap-scroller.
   */
  size?: "strip" | "rail";
}) {
  const frameRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reduce = usePrefersReducedMotion();

  /* No pointer means no hover, so the card has to arm itself. `false` is
     the safe baseline here in both directions: a desktop never falls
     into the observer path, and a phone reaches it one render after
     mount rather than never. */
  const isTouch = useMediaQuery("(hover: none)");

  /* Both are explicit opt-outs from the visitor's side. `saveData` is
     the stated preference; the 2G tiers are the same preference implied
     by the network, and this audience is often on one of them. */
  const frugal = useClientValue(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (!connection) return false;
    return Boolean(
      connection.saveData ||
        connection.effectiveType === "slow-2g" ||
        connection.effectiveType === "2g",
    );
  }, false);

  const canPreview = Boolean(item.previewUrl) && !reduce && !frugal;

  /* Arming attaches the src; the effect below starts the first play once
     the element has one. After that the element is loaded, so a repeat
     activation plays it directly rather than waiting a render. */
  const start = useCallback(() => {
    if (!canPreview) return;
    if (armed) void videoRef.current?.play().catch(() => {});
    else setArmed(true);
  }, [armed, canPreview]);

  const stop = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setPlaying(false);
  }, []);

  const activate = useCallback(() => {
    onActiveChange(true);
    start();
  }, [onActiveChange, start]);

  const deactivate = useCallback(() => {
    onActiveChange(false);
    stop();
  }, [onActiveChange, stop]);

  useEffect(() => {
    const video = videoRef.current;
    if (!armed || !video) return;
    void video.play().catch(() => {});
  }, [armed]);

  /* Touch: in view is the activation. Deliberately *not* wired to
     `onActiveChange` — dimming the other cards is a pointer affordance,
     and driving it from scroll position would dim the strip at random as
     you swipe. The threshold is high enough that a card mostly on
     screen plays and a card halfway off it does not, so on a snap
     scroller roughly one film is ever in flight. */
  useEffect(() => {
    const frame = frameRef.current;
    if (!isTouch || !canPreview || !frame) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) start();
        else stop();
      },
      { threshold: 0.65 },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, [canPreview, isTouch, start, stop]);

  return (
    <motion.article
      ref={frameRef}
      animate={{ opacity: dimmed ? 0.42 : 1 }}
      transition={{ duration: DUR.base, ease: CINE }}
      className="relative shrink-0"
    >
      <button
        type="button"
        onClick={onOpen}
        onPointerEnter={activate}
        onPointerLeave={deactivate}
        onFocus={activate}
        onBlur={deactivate}
        /* The category is in the name deliberately. The cover is
           decorative and the reel is `aria-hidden`, so without it a
           screen-reader visitor could reach the end of the work section
           having been told four titles and four client names and nothing
           whatsoever about what any of the work is. */
        aria-label={`${item.title} for ${item.developer}. ${item.category}. Open the film and the campaign record.`}
        className={cn(
          "group block text-left",
          // 38.25svh is exactly 9:16 of 68svh — the frame fills the
          // pinned screen without ever needing a max-height clamp.
          size === "strip"
            ? "w-[38.25svh] min-w-[240px]"
            : "w-[74vw] sm:w-[46vw] md:w-[34vw]",
        )}
      >
        <div
          className={cn(
            "relative aspect-[9/16] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)]",
            "transition-[transform,border-color] duration-[var(--dur-base)] ease-[var(--ease-cine)]",
            "group-hover:-translate-y-2 group-hover:border-[var(--color-line-strong)]",
            "group-focus-visible:-translate-y-2 group-focus-visible:border-[var(--color-line-strong)]",
          )}
          style={{ background: item.poster }}
        >
          {/* The reel, underneath. */}
          {canPreview && (
            <video
              ref={videoRef}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden="true"
              tabIndex={-1}
              onPlaying={() => setPlaying(true)}
              className={cn(
                "absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--dur-slow)] ease-[var(--ease-cine)]",
                playing ? "opacity-100" : "opacity-0",
              )}
              {...(armed && item.previewUrl ? { src: item.previewUrl } : {})}
            />
          )}

          {/* The cover, on top — dissolves away.
              It sits in an inset box rather than filling the frame: the
              art is 2:3 inside a 9:16 card, so `contain` alone already
              letterboxes it, and pulling the edges in further gives the
              composition room to breathe and keeps it clear of the
              caption. The box, not the image, carries the fade. */}
          {item.coverUrl && (
            <div
              className={cn(
                "absolute inset-x-[12%] bottom-[22%] top-[9%] transition-opacity duration-[var(--dur-slow)] ease-[var(--ease-cine)]",
                playing ? "opacity-0" : "opacity-100",
              )}
              style={
                item.coverNudge
                  ? { transform: `translateY(${item.coverNudge})` }
                  : undefined
              }
            >
              <Image
                src={item.coverUrl}
                alt=""
                fill
                // The strip sizes from viewport height, which `sizes`
                // can't express — 340px covers a 1200px-tall screen.
                sizes="(min-width: 1024px) 340px, (min-width: 768px) 26vw, (min-width: 640px) 35vw, 56vw"
                loading={index < 2 ? "eager" : "lazy"}
                className="object-contain"
              />
            </div>
          )}

          {/* Legibility scrims, at two strengths.
              A playing reel is an unknown quantity — it can be a bright
              daylight frame right behind the caption — so it needs the
              full scrim. The resting cover is known: dark artwork on
              the card's own gradient, centred in the frame, with the
              caption sitting below the art entirely. At full strength
              the scrim swallowed the lower half of the linework, so at
              rest it runs much lighter. */}
          <div
            aria-hidden="true"
            className={cn(
              "absolute inset-x-0 bottom-0 h-[55%] transition-opacity duration-[var(--dur-slow)] ease-[var(--ease-cine)]",
              playing ? "opacity-100" : "opacity-45",
            )}
            style={{
              backgroundImage:
                "linear-gradient(to top, rgba(7,8,11,0.97) 0%, rgba(7,8,11,0.86) 26%, rgba(7,8,11,0.4) 62%, transparent 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className={cn(
              "absolute inset-x-0 top-0 h-[24%] transition-opacity duration-[var(--dur-slow)] ease-[var(--ease-cine)]",
              playing ? "opacity-100" : "opacity-40",
            )}
            style={{
              backgroundImage:
                "linear-gradient(to bottom, rgba(7,8,11,0.75) 0%, rgba(7,8,11,0.25) 55%, transparent 100%)",
            }}
          />

          {/* Caption. */}
          <div className="absolute inset-x-0 bottom-0 p-4 md:p-5">
            <p className="data-sm mb-2 text-[var(--color-sodium-text)]">
              {item.developer}
            </p>
            <h3 className="display text-[clamp(1.35rem,1.8vw,1.75rem)] leading-tight">
              {item.title}
            </h3>
            <p className="mt-1.5 text-[0.8125rem] leading-snug text-[var(--color-bone-soft)]">
              {item.category}
            </p>
          </div>

          {/* The rule draws in as the frame wakes. */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-[var(--color-sodium)] transition-transform duration-[var(--dur-slow)] ease-[var(--ease-cine)] group-hover:scale-x-100 group-focus-visible:scale-x-100"
          />

          {/* Play affordance. A "9:16" label used to sit opposite it;
              it was noise on top of the artwork, repeated four times. */}
          <div className="absolute inset-x-0 top-0 flex items-center justify-end p-4 md:p-5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-line-strong)] bg-[rgba(7,8,11,0.45)] text-[var(--color-bone)] backdrop-blur-sm transition-colors duration-[var(--dur-base)] group-hover:border-[var(--color-sodium)] group-hover:text-[var(--color-sodium-text)]"
            >
              <Play size={12} weight="fill" aria-hidden />
            </span>
          </div>
        </div>
      </button>
    </motion.article>
  );
}
