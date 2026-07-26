import { ASSET_FILES, RESUME_HREF } from "@/generated/assets";
import { workItems, type WorkItem } from "@/content/work";

/**
 * Asset resolution. The repo-level `assets/` folder is the single source of
 * truth for real photography and video. `scripts/sync-assets.mjs`
 * (predev/prebuild) mirrors it into `public/assets` and emits the manifest
 * imported here, so resolution is pure data — no runtime/bundled `fs`.
 *
 * Convention (drop a file, it appears; else graded placeholder is kept):
 *   Hero video    assets/videos/hero.{mp4,webm,mov}
 *   Reach reel    assets/videos/reach.{…} + assets/images/reach.{…}
 *   Portrait      assets/images/portrait.{…}
 *   Masthead mark assets/images/logo.{svg,webp,png,…}
 *   Work film     assets/videos/work/<work-id>.{mp4,webm,mov}
 *   Work cover    assets/images/work/<work-id>-cover.{…}
 *
 * Run `npm run build` after changing assets (home is statically prerendered).
 */

const IMG_EXTS = ["avif", "webp", "jpg", "jpeg", "png"];
const VIDEO_EXTS = ["mp4", "webm", "mov", "m4v"];

const PRESENT = new Set(ASSET_FILES);

const url = (rel: string): string | null =>
  PRESENT.has(rel) ? `/assets/${rel}` : null;

function firstUrl(dir: string, base: string, exts: string[]): string | null {
  for (const ext of exts) {
    const u = url(`${dir}/${base}.${ext}`);
    if (u) return u;
  }
  return null;
}

export const heroVideo = () => firstUrl("videos", "hero", VIDEO_EXTS);

/** Reach section reel — a 9:16 clip beside the audience metrics.
 *  Drop assets/videos/reach.{mp4,webm,mov,m4v}; poster assets/images/reach.{…}. */
export const reachVideo = () => firstUrl("videos", "reach", VIDEO_EXTS);
export const reachPoster = () => firstUrl("images", "reach", IMG_EXTS);
export const portraitImage = () => firstUrl("images", "portrait", IMG_EXTS);

/** Brand logo mark for the masthead — drop assets/images/logo.{svg,webp,png,…}. */
export const logoImage = () =>
  firstUrl("images", "logo", ["svg", "webp", "avif", "png", "jpg", "jpeg"]);

/** Downloadable CV — synced from the repo-level `resume/` folder (newest PDF). */
export const resumeHref = (): string | null => RESUME_HREF;

const workImage = (id: string) =>
  firstUrl("images/work", id, IMG_EXTS) ?? firstUrl("images", id, IMG_EXTS);
const workVideo = (id: string) =>
  firstUrl("videos/work", id, VIDEO_EXTS) ?? firstUrl("videos", id, VIDEO_EXTS);
/** Branded 9:16 cover overlay — assets/images/work/<id>-cover.{…}. Transparent
 *  art that sits over the card's gradient as the resting state (the reel plays
 *  on top on hover / in view). */
const workCover = (id: string) => firstUrl("images/work", `${id}-cover`, IMG_EXTS);

export type ResolvedWorkItem = WorkItem & {
  imageUrl: string | null;
  videoUrl: string | null;
  coverUrl: string | null;
};

/** Work items augmented with resolved image/video URLs (if present). */
export function resolveWorkItems(): ResolvedWorkItem[] {
  return workItems.map((item) => ({
    ...item,
    imageUrl: workImage(item.id),
    videoUrl: workVideo(item.id),
    coverUrl: workCover(item.id),
  }));
}

