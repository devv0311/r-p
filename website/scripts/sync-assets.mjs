import { access } from "node:fs/promises";
const assets = [
  "horizon.webp",
  "story.webp",
  "walkthrough.webp",
  "balcony.mp4",
  "balcony.vtt",
];
await Promise.all(
  assets.map((name) =>
    access(new URL("../public/transit/" + name, import.meta.url)),
  ),
);
console.log("Transit Lens media verified.");
