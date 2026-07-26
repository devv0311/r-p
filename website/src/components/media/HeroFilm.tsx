"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { CINE } from "@/components/motion/ease";
import { useClientValue, usePrefersReducedMotion } from "@/lib/useMediaQuery";

/**
 * The opening frame.
 *
 * The showreel plays full-bleed behind the title, then the grade is
 * applied in CSS on top of it: a dusk wash across the sky end of the
 * frame, sodium warmth low and left where interior light would fall,
 * and a scrim under the type. The footage is the hero — everything
 * above it exists to make white text survivable on top of moving
 * images.
 *
 * The still comes first, always. The reel is 1.9MB and this audience
 * arrives on a phone from a DM, so for the first second or two of a
 * cold load there was nothing behind the title but the grade — a black
 * rectangle where the argument is supposed to be. The poster is the
 * film's own frame 0, so the reel fades in over an image it matches
 * exactly and the cut is invisible.
 *
 * It also means Save-Data and reduced-motion visitors, who never get
 * the video, now get the shot instead of an empty gradient.
 *
 * The push-out (1.06 → 1.00 over 2.4s) is the only scale move on the
 * site: a camera settling, not a zoom. Still and reel sit inside it
 * together, so the settle happens once, to the frame, not to a layer.
 */
export function HeroFilm({
  src,
  poster,
}: {
  src: string | null;
  poster: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);

  // Save-Data is a client-only signal, read without a hydration flip.
  const saveData = useClientValue(
    () =>
      Boolean(
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData,
      ),
    false,
  );
  const allowVideo = Boolean(src) && !reduce && !saveData;

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  // The frame drifts slower than the page — depth, not parallax noise.
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const dim = useTransform(scrollYProgress, [0, 1], [1, 0.35]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !allowVideo) return;

    // React sets `muted` as a property, which some browsers apply too
    // late for the autoplay policy to see. Setting it on the element
    // before play() is what actually makes muted autoplay stick.
    video.muted = true;

    // The element can reach a paintable state before React attaches
    // its listeners, so seed from readyState as well as the event.
    if (video.readyState >= 2) setReady(true);

    void video.play().catch(() => {
      // Refused (or reduced by the OS). The frame is loaded either
      // way, so show it as a still rather than leaving a black hole.
      setReady(true);
    });
  }, [allowVideo]);

  return (
    <div ref={ref} className="absolute inset-0 -z-1 overflow-hidden">
      <motion.div
        className="absolute inset-0"
        style={reduce ? undefined : { y, opacity: dim }}
      >
        <motion.div
          className="absolute inset-[-2%]"
          initial={reduce ? false : { scale: 1.06 }}
          animate={{ scale: 1 }}
          transition={{ duration: 2.4, ease: CINE }}
        >
          {/* The still. Decorative — the h1 in front of it carries the
              meaning — but it is the LCP candidate, so it is fetched at
              priority and sized for the full bleed. */}
          {poster && (
            <Image
              src={poster}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          )}

          {allowVideo && src && (
            <motion.video
              ref={videoRef}
              muted
              loop
              playsInline
              /* The still is already carrying the frame, so there is no
                 reason to pull the whole file before play() asks for it.
                 play() below starts the fetch either way. */
              preload="metadata"
              aria-hidden="true"
              tabIndex={-1}
              onLoadedData={() => setReady(true)}
              onCanPlay={() => setReady(true)}
              onPlaying={() => setReady(true)}
              initial={{ opacity: 0 }}
              animate={{ opacity: ready ? 1 : 0 }}
              transition={{ duration: 1.1, ease: CINE }}
              /* Positioned, not static: the still above it is a `fill`
                 Image and therefore absolute, and a static sibling would
                 paint underneath it however the DOM is ordered. */
              className="absolute inset-0 h-full w-full object-cover"
            >
              <source src={src} type="video/mp4" />
            </motion.video>
          )}
        </motion.div>

        {/* The grade — painted, never animated. */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            // Layer order matters: the first entry paints on top. The
            // plate is a bright daylight shot, so the grade has to do
            // real work — masthead and slate line sit over the top
            // eighth of the frame and must stay readable there.
            background: [
              // masthead scrim
              "linear-gradient(to bottom, rgba(7,8,11,0.88) 0%, rgba(7,8,11,0.45) 12%, transparent 30%)",
              // type scrim
              "linear-gradient(to top, rgba(7,8,11,0.97) 0%, rgba(7,8,11,0.86) 24%, rgba(7,8,11,0.3) 58%, transparent 80%)",
              // sky — pulls the highlights toward dusk
              "radial-gradient(95% 65% at 78% 0%, rgba(27,36,56,0.75), transparent 64%)",
              // interior light, low left
              "radial-gradient(70% 50% at 8% 92%, rgba(240,185,104,0.14), transparent 60%)",
              // vignette
              "radial-gradient(125% 100% at 50% 45%, transparent 34%, rgba(7,8,11,0.72) 100%)",
              // base cool-down — the whole plate, one stop under
              "linear-gradient(rgba(12,16,26,0.52), rgba(12,16,26,0.52))",
            ].join(","),
          }}
        />
      </motion.div>
    </div>
  );
}
