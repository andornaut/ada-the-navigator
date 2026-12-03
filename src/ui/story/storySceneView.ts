import type { CanvasBox, StoryOverlay, StoryScenePreview } from "../../art/index.ts";
import { storyOverlayCrop } from "./storyCompositions.ts";

export type { StoryScenePreview } from "../../art/index.ts";

/** The existing story overlay node, shared by the scene and its thumbnail. */
export function createStoryOverlay(
  overlay: StoryOverlay,
  node = document.createElement("div"),
): HTMLDivElement {
  node.className = "ada-story-overlay";
  node.dataset.overlay = overlay.id;
  const { box } = overlay;
  Object.assign(node.style, {
    backgroundImage: `url('${overlay.url}')`,
    ...storyOverlayCrop(overlay.source),
    height: `${box.height}%`,
    left: `${box.left}%`,
    top: `${box.top}%`,
    width: `${box.width}%`,
  });
  return node;
}

// A box on the canvas as a box on the crop, both in percentages of their own size.
const withinCrop = (crop: CanvasBox, box: CanvasBox): CanvasBox => ({
  height: (box.height / crop.height) * 100,
  left: ((box.left - crop.left) / crop.width) * 100,
  top: ((box.top - crop.top) / crop.height) * 100,
  width: (box.width / crop.width) * 100,
});

// The background position that shows a crop's offset along one axis: a percentage of the
// image's overflow past the target, as CSS positions a larger background.
const cropPosition = (offset: number, length: number) =>
  length >= 100 ? 0 : (offset / (100 - length)) * 100;

/**
 * Apply a resolved canonical scene without another parser or a baked thumbnail, showing only its
 * crop when it gives one, else the whole canvas.
 */
export function setStoryScenePreview(
  scene: StoryScenePreview | undefined,
  legacyUrl: string | undefined,
  target: HTMLElement,
): void {
  target.style.backgroundImage =
    scene?.url || legacyUrl ? `url('${scene?.url ?? legacyUrl}')` : "none";
  const crop = scene?.crop;
  target.style.backgroundSize = crop
    ? `${(100 * 100) / crop.width}% ${(100 * 100) / crop.height}%`
    : "";
  target.style.backgroundPosition = crop
    ? `${cropPosition(crop.left, crop.width)}% ${cropPosition(crop.top, crop.height)}%`
    : "";
  target.replaceChildren(
    ...(scene?.overlays.map((overlay) =>
      createStoryOverlay(crop ? { ...overlay, box: withinCrop(crop, overlay.box) } : overlay),
    ) ?? []),
  );
}
