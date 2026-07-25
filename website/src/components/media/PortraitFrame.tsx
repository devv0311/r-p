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
            className="object-cover"
          />
        </motion.div>

        {/* Grade + credit scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: [
              "radial-gradient(80% 60% at 80% 0%, rgba(27,36,56,0.4), transparent 60%)",
              "linear-gradient(to top, rgba(7,8,11,0.88) 0%, rgba(7,8,11,0.25) 34%, transparent 62%)",
            ].join(","),
          }}
        />
      </div>

      <figcaption className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-4 p-4 md:p-5">
        <span className="data-sm text-[var(--color-bone)]">
          {site.name} — {site.handle}
        </span>
        <span className="data-sm hidden text-[var(--color-bone-soft)] sm:block">
          Gurugram → Dubai
        </span>
      </figcaption>
    </figure>
  );
}
