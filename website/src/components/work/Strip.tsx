"use client";

import { useRef, useState } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { ReelCard } from "./ReelCard";
import { Theater } from "./Theater";
import type { ResolvedWorkItem } from "@/lib/assets";
import { useMediaQuery, usePrefersReducedMotion } from "@/lib/useMediaQuery";

/**
 * Leader card width, and the first term of the track geometry.
 *
 * Its text is inset by a gutter (see `pl` on the card). The strip is
 * already part-translated by the time the section pins, and that
 * offset grows with viewport height, so on a tall display the card
 * box crosses the left edge. The inset means only the empty box goes
 * off-screen, never the words, at any height.
 */
const LEADER_W = "clamp(300px, 30vw, 460px)";
/** 9:16 of the 68svh frame height. Cards size from height, not width. */
const CARD_W = "38.25svh";
/** gap-6 */
const GAP = "1.5rem";
/**
 * Dwell at the end of the travel, as a fraction of the travel itself.
 * Without it the section unpinned on the exact frame the last card
 * finished arriving, so the page lurched onward the moment you'd seen
 * it. This is extra scroll during which the strip holds still, fully
 * revealed, before releasing.
 *
 * It is a ratio rather than a viewport length for one reason: the
 * playhead has to finish exactly when the strip stops moving. Both the
 * transform and the playhead are driven by `min(1, p * SPAN)`, so the
 * relationship only holds if the total span is a known multiple of the
 * travel. As a `vh` value it was not, and the playhead ran on the
 * section's full scroll instead: the last card landed with the bar only
 * halfway across, then the remaining half filled while nothing moved.
 */
const HOLD_RATIO = 0.45;
/** Scroll span as a multiple of the travel: the move, then the dwell. */
const SPAN = 1 + HOLD_RATIO;

type CardRenderer = (
  item: ResolvedWorkItem,
  index: number,
  size: "strip" | "rail",
) => React.ReactNode;

/**
 * THE STRIP — the site's signature.
 *
 * Every campaign here was authored 9:16, so the work is presented the
 * way it actually exists: as a strip of vertical frames. On a large
 * screen the section pins and the strip tracks sideways at 1:1 with
 * the scroll — a metre of page equals a metre of film, which is why it
 * reads as moving a filmstrip rather than as hijacked scrolling.
 *
 * Three modes, in order of capability:
 *   reduced-motion → a plain grid, no pinning, no travel
 *   small screens  → native horizontal scroll with snap points
 *   ≥1024px        → the pinned strip
 *
 * The pinned mode is a pure enhancement: it is only reached after
 * mount, and every mode renders the same cards and the same content.
 */
export function Strip({ items }: { items: ResolvedWorkItem[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [open, setOpen] = useState<ResolvedWorkItem | null>(null);

  const reduce = usePrefersReducedMotion();
  const isWide = useMediaQuery("(min-width: 1024px)");
  const pinned = isWide && !reduce;

  const card: CardRenderer = (item, index, size) => (
    <ReelCard
      key={item.id}
      item={item}
      index={index}
      size={size}
      onOpen={() => setOpen(item)}
      dimmed={active !== null && active !== index}
      onActiveChange={(isActive) =>
        setActive((current) =>
          isActive ? index : current === index ? null : current,
        )
      }
    />
  );

  return (
    <>
      {pinned ? (
        <PinnedStrip items={items} card={card} />
      ) : reduce ? (
        /* Reduced motion: a grid. Same cards, no travel. */
        <div className="mx-auto grid w-full max-w-[var(--container-max)] grid-cols-1 gap-6 px-[var(--gutter)] sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item, index) => card(item, index, "rail"))}
        </div>
      ) : (
        /* Small screens: native horizontal scroll with snap points. */
        <>
          <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-[var(--gutter)] pb-4">
            {items.map((item, index) => (
              <div key={item.id} className="snap-start">
                {card(item, index, "rail")}
              </div>
            ))}
          </div>
        </>
      )}

      <Theater item={open} onClose={() => setOpen(null)} />
    </>
  );
}

/**
 * The pinned strip, as its own component so `useScroll` mounts with
 * the element it measures.
 *
 * Keeping the hook in the parent meant it ran in every mode — including
 * the ones that never render the target — and Motion correctly
 * complained that the ref was defined but never hydrated. A scroll
 * tracker belongs with the thing it tracks.
 */
function PinnedStrip({
  items,
  card,
}: {
  items: ResolvedWorkItem[];
  card: CardRenderer;
}) {
  const outerRef = useRef<HTMLDivElement>(null);

  /* The track's width is authored, not discovered: leader + N frames +
     N gaps + the leading gutter. Deriving it in CSS instead of
     measuring the DOM means the section height and the travel distance
     are correct on the very first paint — no ResizeObserver round
     trip, no layout read, and nothing to go stale on resize. */
  // Both gutters count. Only the leading one was included before, so
  // the travel stopped with the last frame flush against the right
  // edge; the second term is the breathing space after it.
  const trackWidth = `calc(${LEADER_W} + (${items.length} * ${CARD_W}) + (${items.length} * ${GAP}) + (2 * var(--gutter)))`;
  const travel = `max(0px, calc(${trackWidth} - 100vw))`;

  const { scrollYProgress } = useScroll({
    // Starting at "start start" meant the frames rode all the way up
    // the viewport dead still, then snapped into sideways motion the
    // instant they pinned. Beginning slightly earlier overlaps the two,
    // so the strip is already drifting as it settles.
    //
    // 6% is the ceiling, not a taste call: the strip is already
    // translated by the time it pins, and past roughly 7% that offset
    // exceeds the leading gutter and starts clipping the left edge of
    // the leader card.
    target: outerRef,
    offset: ["start 6%", "end end"],
  });
  // Unitless 0→1, handed to CSS so the transform and the playhead can
  // both be expressed against the same authored geometry as the height.
  const progressUnit = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <div
      ref={outerRef}
      style={
        {
          "--strip-travel": travel,
          "--strip-span": SPAN,
          // The section is taller than the travel by exactly the dwell.
          height: `calc(100svh + (var(--strip-travel) * ${SPAN}))`,
        } as React.CSSProperties
      }
      className="relative"
    >
      {/* The progress variable lives on the sticky container, not on the
          track, because the playhead is the track's *sibling*: set on the
          track it would not inherit down to the bar, `min()` would take an
          invalid operand, the whole declaration would be dropped and the
          bar would sit at its auto width of 100% from the first frame.
          One ancestor, two readers, guaranteed in step. */}
      <motion.div
        style={{ "--strip-p": progressUnit } as React.CSSProperties}
        className="sticky top-0 flex h-[100svh] flex-col justify-center overflow-hidden pt-[80px]"
      >
        <div
          style={
            {
              // `min(1, p * span)` is the single source of truth for how
              // far along the strip is. It reaches 1 when the last card
              // lands, then holds while the dwell is spent. The playhead
              // below reads the identical expression.
              transform:
                "translate3d(calc(-1 * var(--strip-travel) * min(1, var(--strip-p) * var(--strip-span))), 0, 0)",
            } as React.CSSProperties
          }
          className="flex w-max items-center gap-6 px-[var(--gutter)] will-change-transform"
        >
          {/* Leader card. A filmstrip starts with one, and it also
              guarantees the track is wider than the viewport — with
              only four frames, a wide screen would otherwise fit them
              all and the pin would have nothing to move.

              It used to read "The strip / 4 campaigns, 3 developers."
              Two faults, both self-inflicted: it named the widget rather
              than the work, and it counted a deliberately curated list
              downward — the one place on the page that volunteered how
              short it is. Scope of ownership is the stronger fact and it
              is the one every entry's Role row can back up. */}
          <div className="w-[clamp(300px,30vw,460px)] shrink-0 pl-[var(--gutter)] pr-4">
            <p className="data mb-5 text-[var(--color-sodium-text)]">
              Selected work
            </p>
            <p className="display text-[clamp(1.75rem,3vw,2.75rem)] leading-[1.1]">
              Campaigns,
              <br />
              <em className="display-italic">start to finish.</em>
            </p>
          </div>

          {items.map((item, index) => card(item, index, "strip"))}
        </div>

        {/* Playhead. Same expression as the transform above, so it is
            full at the exact moment the last frame arrives. */}
        <div className="mx-[var(--gutter)] mt-10 h-px bg-[var(--color-line)]">
          <div
            className="h-px bg-[var(--color-sodium)]"
            style={{
              width: "calc(100% * min(1, var(--strip-p) * var(--strip-span)))",
            }}
          />
        </div>
      </motion.div>
    </div>
  );
}
