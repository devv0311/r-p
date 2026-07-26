"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useInView } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { cn } from "@/lib/cn";

/**
 * The reach reel — the audience, made visible beside the numbers that
 * count it.
 *
 * It is 4.9MB, so nothing is fetched until the section is genuinely
 * approaching the viewport. It plays muted by default (the only
 * behaviour browsers will allow unprompted, and the only one that
 * isn't rude); sound is opt-in via a real control.
 *
 * Reduced motion: it does not autoplay. The poster stands, and the
 * same control starts it deliberately.
 */
export function ReachReel({
  src,
  poster,
  caption,
}: {
  src: string;
  poster: string | null;
  caption: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = usePrefersReducedMotion();
  const near = useInView(wrapRef, { once: true, margin: "0px 0px 40% 0px" });

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  // Loading is derived: approaching the viewport, or asked for.
  const [requested, setRequested] = useState(false);
  const loaded = requested || (near && !reduce);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !loaded) return;
    // Autoplay only when motion is welcome — but an explicit press
    // always starts it, reduced motion or not.
    if (reduce && !requested) return;
    void video.play().catch(() => {});
  }, [loaded, reduce, requested]);

  const toggleSound = () => {
    setRequested(true);
    const video = videoRef.current;
    // First press with nothing loaded yet: mount the element unmuted,
    // and let the mount effect start it.
    if (!video) {
      setMuted(false);
      return;
    }
    if (video.paused) void video.play().catch(() => {});
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  return (
    <figure
      ref={wrapRef}
      className="relative mx-auto w-full max-w-[320px] lg:max-w-none"
    >
      <div
        className="relative aspect-[9/16] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-night)]"
        style={{
          backgroundImage:
            "radial-gradient(110% 80% at 50% 100%, rgba(46,61,92,0.5), transparent 60%)",
        }}
      >
        {poster && (
          <Image
            src={poster}
            alt=""
            fill
            sizes="(min-width: 1024px) 30vw, 320px"
            className={cn(
              "object-cover transition-opacity duration-[var(--dur-slow)]",
              playing ? "opacity-0" : "opacity-100",
            )}
          />
        )}

        {loaded && (
          <video
            ref={videoRef}
            muted={muted}
            loop
            playsInline
            preload="metadata"
            poster={poster ?? undefined}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--dur-slow)]",
              playing ? "opacity-100" : "opacity-0",
            )}
          >
            <source src={src} type="video/mp4" />
          </video>
        )}

        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/3"
          style={{
            backgroundImage:
              "linear-gradient(to top, rgba(7,8,11,0.9), transparent)",
          }}
        />

        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 p-4">
          <figcaption className="data-sm text-[var(--color-bone)]">
            {caption}
          </figcaption>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={!muted}
            className="data-sm inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[var(--radius-pill)] border border-[var(--color-line-strong)] bg-[rgba(7,8,11,0.55)] px-4 text-[var(--color-bone)] backdrop-blur-sm transition-colors duration-[var(--dur-base)] hover:border-[var(--color-sodium)] hover:text-[var(--color-sodium-text)]"
          >
            {muted ? "Sound on" : "Sound off"}
          </button>
        </div>
      </div>
    </figure>
  );
}
