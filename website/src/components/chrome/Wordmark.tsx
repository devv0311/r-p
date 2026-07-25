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
      aria-label={`${site.name} — home`}
      className={cn("group inline-flex items-center gap-3", className)}
    >
      {logo && (
        <Image
          src={logo}
          alt=""
          width={34}
          height={34}
          priority
          className="h-[30px] w-[30px] rounded-[var(--radius-sm)] object-contain opacity-90 transition-opacity duration-[var(--dur-base)] group-hover:opacity-100 md:h-[34px] md:w-[34px]"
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
