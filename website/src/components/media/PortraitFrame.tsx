"use client";

import Image from "next/image";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { site } from "@/content/site";

/**
 * Portrait, framed as a film still.
 *
 * The image drifts a little slower than the page inside its own frame,
 * which is the whole effect — it gives the spread depth without
 * anything appearing to move. Under reduced motion the drift is simply
 * absent; the frame is identical.
 *
 * The framing and the grade are doing repair work. The source is a
 * full-length snapshot in an office corridor: the subject holds about a
 * third of the width, there is a wall of blank plaster to his right, and
 * a row of switch plates sits at knee height in the lower left — on the
 * one image on a site whose argument is that this person makes things
 * look cinematic. Pushing in to the upper body puts the face at portrait
 * scale and takes the fittings out of frame entirely, and the grade
 * pulls the neutral office light toward the same dusk the rest of the
 * page is lit by.
 *
 * None of that makes it a shot he took. It is a holding position for a
 * frame that should be re-taken on the camera listed two rows below it.
 */
export function PortraitFrame({ src }: { src: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = usePrefersReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], ["-6%", "6%"]);

  return (
    <figure ref={ref} className="relative">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-night)]">
        <motion.div
          className="absolute inset-[-6%]"
          style={reduce ? undefined : { y }}
        >
          <Image
            src={src}
            alt={`Portrait of ${site.name}`}
            fill
            sizes="(min-width: 1024px) 42vw, 100vw"
            /* The crop: push in, then push the frame down the figure so
               it lands on the head and folded arms instead of the full
               standing shot with the floor and the switch plates in it.
               `object-position` alone cannot do this — the source is only
               a little taller than the 4:5 window, so there is barely any
               overflow for it to bias. The translate is what moves the
               frame; the scale is what makes the face portrait-sized. */
            className="translate-y-[21%] scale-[1.7] object-cover object-[50%_0%]"
            style={{
              // Office fluorescent, taken two stops toward the room the
              // rest of the page is lit in: colour pulled back so the
              // plaid stops shouting, contrast lifted so the figure
              // separates from the panelling behind him.
              filter: "saturate(0.62) contrast(1.1) brightness(0.94)",
            }}
          />
        </motion.div>

        {/* Grade + credit scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: [
              // dusk through the window, top right — the hero's sky
              "radial-gradient(85% 60% at 82% -5%, rgba(27,36,56,0.55), transparent 62%)",
              // the one warm source, low and left, as everywhere else
              "radial-gradient(75% 55% at 6% 88%, rgba(240,185,104,0.13), transparent 62%)",
              // vignette — a lens, not a filter preset
              "radial-gradient(120% 95% at 50% 42%, transparent 38%, rgba(7,8,11,0.6) 100%)",
              // credit scrim
              "linear-gradient(to top, rgba(7,8,11,0.9) 0%, rgba(7,8,11,0.3) 30%, transparent 58%)",
            ].join(","),
          }}
        />
      </div>

      <figcaption className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-4 p-4 md:p-5">
        <span className="data-sm text-[var(--color-bone)]">
          {site.name}, {site.handle}
        </span>
        <span className="data-sm hidden text-[var(--color-bone-soft)] sm:block">
          Gurugram → Dubai
        </span>
      </figcaption>
    </figure>
  );
}
