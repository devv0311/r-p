import {
  EnvelopeSimple,
  InstagramLogo,
  LinkedinLogo,
  YoutubeLogo,
} from "@phosphor-icons/react/dist/ssr";
import type { SocialPlatform } from "@/content/site";

/**
 * Social glyphs, from Phosphor.
 *
 * These were hand-drawn SVG paths. Hand-rolling brand marks means
 * carrying the maintenance of nine one-off paths and getting the
 * optical weights subtly wrong against each other; a real icon family
 * is drawn on one grid at one stroke weight. The `/dist/ssr` entry
 * keeps them renderable from Server Components.
 *
 * ICON_WEIGHT is the site-wide stroke: one weight, every glyph.
 */
export const ICON_WEIGHT = "light" as const;

const GLYPHS = {
  linkedin: LinkedinLogo,
  instagram: InstagramLogo,
  youtube: YoutubeLogo,
  email: EnvelopeSimple,
} satisfies Record<SocialPlatform, React.ElementType>;

export function SocialIcon({
  platform,
  className,
  size = 20,
}: {
  platform: SocialPlatform;
  className?: string;
  size?: number;
}) {
  const Glyph = GLYPHS[platform];
  return (
    <Glyph size={size} weight={ICON_WEIGHT} className={className} aria-hidden />
  );
}
