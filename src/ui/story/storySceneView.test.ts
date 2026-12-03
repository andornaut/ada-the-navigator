import { afterEach, expect, it, vi } from "vitest";

import type { StoryOverlay } from "./storyArt.ts";
import { createStoryOverlay, setStoryScenePreview } from "./storySceneView.ts";

afterEach(() => vi.unstubAllGlobals());

function fixture() {
  const make = () => ({
    children: [] as unknown[],
    className: "",
    dataset: {},
    replaceChildren(...nodes: unknown[]) {
      this.children = nodes;
    },
    style: {},
  });
  vi.stubGlobal("document", { createElement: make });
  return make() as unknown as HTMLElement;
}

const rock: StoryOverlay = {
  box: { height: 10, left: 40, top: 50, width: 20 },
  id: "unpolished-rock",
  source: { height: 200, rect: { height: 100, width: 100, x: 100, y: 0 }, width: 200 },
  url: "/art/story-composed/prop-unpolished-rock.webp",
};

it("retains ordered canonical room layers and encoded sheet crops in the thumbnail", () => {
  const target = fixture();
  const recorder = {
    box: rock.box,
    id: "recorder",
    url: "/art/story-composed/prop-recorder.webp",
  };
  setStoryScenePreview(
    { overlays: [rock, recorder], url: "/art/story-composed/base-house.webp" },
    "/obsolete-room.png",
    target,
  );
  expect(target.style.backgroundImage).toContain("base-house.webp");
  const layers = [...target.children] as HTMLElement[];
  expect(layers.map((node) => node.dataset.overlay)).toEqual(["unpolished-rock", "recorder"]);
  expect(layers[0]!.style.backgroundPosition).toBe("100% 0%");
  expect(layers[0]!.style.backgroundSize).toBe("200% 200%");
  expect(layers[0]!.style.top).toBe("50%");
  expect(layers[1]!.style.backgroundImage).toContain("prop-recorder.webp");
});

it("shows only a scene's thumbnail crop, its layers placed within it", () => {
  const target = fixture();
  const crop = { height: 40, left: 25, top: 10, width: 50 };
  setStoryScenePreview({ crop, overlays: [rock], url: "/base.webp" }, undefined, target);
  // The canvas scaled so the crop fills the target, offset to the crop's corner.
  expect(target.style.backgroundSize).toBe("200% 250%");
  const [x, y] = target.style.backgroundPosition.split(" ").map((value) => parseFloat(value));
  expect(x).toBeCloseTo(50, 9);
  expect(y).toBeCloseTo((10 / 60) * 100, 9);
  const [layer] = [...target.children] as HTMLElement[];
  expect(layer!.style.left).toBe("30%");
  expect(layer!.style.top).toBe("100%");
  expect(layer!.style.width).toBe("40%");
  expect(layer!.style.height).toBe("25%");
  // A scene without a crop, or a galaxy preview, shows the whole image again.
  setStoryScenePreview({ overlays: [rock], url: "/base.webp" }, undefined, target);
  expect(target.style.backgroundSize).toBe("");
  expect(target.style.backgroundPosition).toBe("");
  expect(([...target.children] as HTMLElement[])[0]!.style.left).toBe("40%");
});

it("removes Earth layers when returning to a galaxy or an unavailable preview", () => {
  const target = fixture();
  setStoryScenePreview({ overlays: [rock], url: "/base.webp" }, undefined, target);
  setStoryScenePreview(undefined, "/galaxy.png", target);
  expect(target.children).toHaveLength(0);
  expect(target.style.backgroundImage).toContain("galaxy.png");
  setStoryScenePreview(undefined, undefined, target);
  expect(target.style.backgroundImage).toBe("none");
});

it("reuses a live story overlay node while applying the next canonical layer crop", () => {
  fixture();
  const first = createStoryOverlay(rock);
  expect(createStoryOverlay({ box: rock.box, id: "recorder", url: rock.url }, first)).toBe(first);
  expect(first.dataset.overlay).toBe("recorder");
  expect(first.style.backgroundSize).toBe("100% 100%");
});
