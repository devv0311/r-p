"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Play } from "@phosphor-icons/react/dist/ssr";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import type { ResolvedWorkItem } from "@/lib/assets";
import { CINE, DUR } from "@/components/motion/ease";
import { cn } from "@/lib/cn";

/**
 * One frame of the strip.
 *
 * Rest → hover is a crossfade, not a swap: the branded cover dissolves
 * as the campaign's own reel comes up underneath it, the frame lifts a
 * few pixels, and a sodium rule draws across the base. The reel is the
 * proof, so hovering should feel like the footage was always running
 * and the cover simply lifted off it.
 *
 * The films are 8–12MB each. Nothing is fetched until you point at a
 * card (`preload="none"` plus a late `src`), so the section costs four
 * images on load and no video at all.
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reduce = usePrefersReducedMotion();

  const canPreview = Boolean(item.videoUrl) && !reduce;

  const activate = useCallback(() => {
    onActiveChange(true);
    if (!canPreview) return;
    setArmed(true);
  }, [canPreview, onActiveChange]);

  const deactivate = useCallback(() => {
    onActiveChange(false);
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setPlaying(false);
  }, [onActiveChange]);

  useEffect(() => {
    const video = videoRef.current;
    if (!armed || !video) return;
    void video.play().catch(() => {});
  }, [armed]);

  return (
    <motion.article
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
        aria-label={`${item.title} for ${item.developer}, open film and campaign detail`}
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
            "transition-[transform,border-color] duration-[var(--dur-base)] ease-[cubic-bezier(0.16,1,0.3,1)]",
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
                "absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)]",
                playing ? "opacity-100" : "opacity-0",
              )}
              {...(armed && item.videoUrl ? { src: item.videoUrl } : {})}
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
                "absolute inset-x-[12%] bottom-[22%] top-[9%] transition-opacity duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)]",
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
              "absolute inset-x-0 bottom-0 h-[55%] transition-opacity duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)]",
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
              "absolute inset-x-0 top-0 h-[24%] transition-opacity duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)]",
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
            className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-[var(--color-sodium)] transition-transform duration-[var(--dur-slow)] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100 group-focus-visible:scale-x-100"
          />

          {/* Play affordance. The format label that used to sit
              opposite it is gone — the section's slate line already
              states 9:16 once, and repeating it on all four frames was
              noise on top of the artwork. */}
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
