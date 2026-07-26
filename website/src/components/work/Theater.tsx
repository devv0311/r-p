"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { X } from "@phosphor-icons/react/dist/ssr";
import { ICON_WEIGHT } from "@/components/chrome/SocialIcon";
import type { ResolvedWorkItem } from "@/lib/assets";
import { lockScroll } from "@/lib/smooth-scroll";

/**
 * The theater — a campaign, projected.
 *
 * Native <dialog> so focus trapping, Escape and inertness are the
 * platform's job rather than ours. This is where the reel plays at
 * size, with sound and controls, next to the full record of the
 * campaign: developer, role, content, objective and — where there is
 * one — outcome.
 */
export function Theater({
  item,
  onClose,
}: {
  item: ResolvedWorkItem | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (item && !dialog.open) {
      dialog.showModal();
      lockScroll(true);
      void videoRef.current?.play().catch(() => {});
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item]);

  useEffect(() => () => lockScroll(false), []);

  const handleClose = () => {
    videoRef.current?.pause();
    lockScroll(false);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="theater"
      onClose={handleClose}
      onCancel={handleClose}
      // Clicking the backdrop (the dialog element itself, outside the
      // panel) dismisses — expected of a lightbox.
      onClick={(event) => {
        if (event.target === dialogRef.current) handleClose();
      }}
      aria-label={item ? `${item.title}, ${item.developer}` : undefined}
    >
      {item && (
        <div className="flex h-full flex-col overflow-y-auto px-[var(--gutter)] py-5 md:justify-center">
          <div className="mx-auto w-full max-w-[var(--container-max)]">
            <div className="mb-5 flex items-center justify-between gap-6">
              <p className="data text-[var(--color-sodium-text)]">
                {item.developer}
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="data flex items-center gap-2.5 py-1 text-[var(--color-bone)]"
              >
                Close
                <X size={18} weight={ICON_WEIGHT} aria-hidden />
              </button>
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-14">
              {/* The reel */}
              <div
                className="relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-line)] lg:mx-0 lg:max-w-none"
                style={{ background: item.poster }}
              >
                {item.videoUrl ? (
                  <video
                    ref={videoRef}
                    controls
                    loop
                    playsInline
                    preload="metadata"
                    /* Chrome's overflow menu otherwise offers Download on
                       every master. This is a portfolio, not a delivery
                       folder; the reel is here to be watched, not
                       collected. Neither attribute is a security
                       control — it removes the invitation, not the
                       possibility. */
                    controlsList="nodownload noremoteplayback"
                    disablePictureInPicture
                    className="h-full w-full object-cover"
                  >
                    <source src={item.videoUrl} type="video/mp4" />
                  </video>
                ) : (
                  item.coverUrl && (
                    <Image
                      src={item.coverUrl}
                      alt={`${item.title} cover art`}
                      fill
                      sizes="320px"
                      className="object-cover"
                    />
                  )
                )}
              </div>

              {/* The record */}
              <div className="pb-6">
                <h2 className="display text-[clamp(2rem,4.5vw,3.5rem)]">
                  {item.title}
                </h2>
                <p className="data mt-3">{item.category}</p>

                <p className="mt-6 max-w-[58ch] text-pretty text-[1rem] leading-[1.7] text-[var(--color-bone-soft)]">
                  {item.description}
                </p>

                <dl className="mt-9">
                  {item.details.map((detail) => (
                    <div
                      key={detail.label}
                      className="grid grid-cols-1 gap-1 border-t border-[var(--color-line)] py-4 last:border-b sm:grid-cols-[8rem_1fr] sm:gap-6"
                    >
                      <dt className="data pt-1">{detail.label}</dt>
                      <dd className="text-[0.9375rem] leading-[1.6] text-[var(--color-bone)]">
                        {detail.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
