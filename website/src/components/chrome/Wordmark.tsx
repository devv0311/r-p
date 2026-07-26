import Image from "next/image";
import { site } from "@/content/site";
import { logoImage } from "@/lib/assets";
import { cn } from "@/lib/cn";

/**
 * Masthead. The name is set in the display face and the handle sits
 * under it in the data voice — the same relationship as a title card
 * and its credit line.
 */
export function Wordmark({
  className,
  showHandle = true,
}: {
  className?: string;
  showHandle?: boolean;
}) {
  const logo = logoImage();

  return (
    <a
      href="#top"
      aria-label={`${site.name}, home`}
      /* min-h-11: the mark is 42px on small screens, which left the whole
         home link a pixel under the 44px touch floor. */
      className={cn("group inline-flex min-h-11 items-center gap-3", className)}
    >
      {logo && (
        <Image
          src={logo}
          alt=""
          width={56}
          height={56}
          priority
          className="h-[42px] w-[42px] rounded-[var(--radius-sm)] object-contain opacity-90 transition-opacity duration-[var(--dur-base)] group-hover:opacity-100 md:h-[52px] md:w-[52px]"
        />
      )}
      <span className="flex flex-col leading-none">
        <span className="display text-[1.0625rem] tracking-[0.01em] md:text-[1.1875rem]">
          {site.name}
        </span>
        {showHandle && (
          <span className="data-sm mt-1 text-[var(--color-bone-mute)] transition-colors duration-[var(--dur-base)] group-hover:text-[var(--color-sodium-text)]">
            {site.handle}
          </span>
        )}
      </span>
    </a>
  );
}
