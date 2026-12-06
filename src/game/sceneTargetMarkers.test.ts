import { describe, expect, it, vi } from "vitest";

import { partKey } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import {
  acknowledgeCacheSprite,
  acknowledgePrimitiveTarget,
  acknowledgeTargetDraws,
  beginPoiArtFrame,
  poiArtTops,
  recordPoiArtTop,
  recordTargetArtLayer,
} from "./sceneTargetMarkers.ts";

function fixture() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  model.state.dialogue = null;
  model.state.flight!.objects = [
    { hp: 1, id: "target", kind: "destination", radius: 20, x: 0, y: 0 },
  ];
  const displayed = vi.spyOn(model, "markerTargetDisplayed").mockImplementation(() => {});
  const glint = vi.spyOn(model, "markerGlintDisplayed").mockImplementation(() => {});
  const node = {
    alpha: 1,
    getBounds: () => ({ bottom: 20, left: -5, right: 15, top: 0 }),
    visible: true,
  };
  const context = {
    enemySprites: new Map([["target", node]]),
    landmarkSprites: new Map(),
    model,
    revealGroups: new Map(),
    salvagedGroups: new Map(),
    settingsOpen: false,
    warpCover: false,
  };
  return { context, displayed, glint, node };
}

describe("actual target render acknowledgment", () => {
  it("requires an unmasked placed cache sprite crossing the view", () => {
    const f = fixture();
    const cache = vi.spyOn(f.context.model, "discoveryCacheDisplayed");
    const id = "chunk:0,1:2";
    acknowledgeCacheSprite(f.context, { ...f.node, mask: {} }, id);
    acknowledgeCacheSprite(f.context, { ...f.node, visible: false }, id);
    f.context.settingsOpen = true;
    acknowledgeCacheSprite(f.context, f.node, id);
    expect(cache).not.toHaveBeenCalled();
    f.context.settingsOpen = false;
    acknowledgeCacheSprite(f.context, f.node, id);
    expect(cache).toHaveBeenCalledExactlyOnceWith(id);
    expect(f.displayed).not.toHaveBeenCalled();
  });

  it("acknowledges a partially drawn target once across render collections", () => {
    const f = fixture();
    f.context.revealGroups.set("target", f.node);
    acknowledgeTargetDraws(f.context);
    expect(f.displayed).toHaveBeenCalledExactlyOnceWith("target");
  });

  it.each(["enemySprites", "salvagedGroups"] as const)(
    "identifies a wreck site by its frigate wreck in %s",
    (nodes) => {
      const f = fixture();
      f.context.enemySprites.clear();
      f.context[nodes].set(partKey("poi:1:0,0:0:salvage", "base"), f.node);
      acknowledgeTargetDraws(f.context);
      expect(f.displayed).toHaveBeenCalledExactlyOnceWith("poi:1:0,0:0");
    },
  );

  it("does not identify a projected object without a render node", () => {
    const f = fixture();
    f.context.enemySprites.clear();
    acknowledgeTargetDraws(f.context);
    expect(f.displayed).not.toHaveBeenCalled();
  });

  it.each(["hidden-parent", "transparent-parent", "masked-node", "masked-parent"])(
    "does not identify through %s",
    (kind) => {
      const f = fixture();
      const parent = { ...f.node };
      if (kind === "hidden-parent") {
        parent.visible = false;
      }
      if (kind === "transparent-parent") {
        parent.alpha = 0;
      }
      if (kind === "masked-node") {
        Object.assign(f.node, { mask: {} });
      }
      if (kind === "masked-parent") {
        Object.assign(parent, { mask: {} });
      }
      Object.assign(f.node, { parentContainer: parent });
      acknowledgeTargetDraws(f.context);
      expect(f.displayed).not.toHaveBeenCalled();
    },
  );

  it.each(["hidden", "transparent", "outside", "empty"])("ignores %s nodes", (kind) => {
    const f = fixture();
    if (kind === "hidden") {
      f.node.visible = false;
    }
    if (kind === "transparent") {
      f.node.alpha = 0;
    }
    if (kind === "outside") {
      f.node.getBounds = () => ({ bottom: -1, left: 0, right: 20, top: -21 });
    }
    if (kind === "empty") {
      f.node.getBounds = () => ({ bottom: 0, left: 0, right: 0, top: 0 });
    }
    acknowledgeTargetDraws(f.context);
    expect(f.displayed).not.toHaveBeenCalled();
  });

  it.each(["settings", "warp", "dialogue", "docked"])(
    "does not acknowledge objects covered by %s",
    (kind) => {
      const f = fixture();
      if (kind === "settings") {
        f.context.settingsOpen = true;
      }
      if (kind === "warp") {
        f.context.warpCover = true;
      }
      if (kind === "dialogue") {
        f.context.model.state.dialogue = {
          choices: [],
          context: "test",
          text: "Covered",
          title: "Ada",
        };
      }
      if (kind === "docked") {
        f.context.model.state.docked = "station";
      }
      acknowledgeTargetDraws(f.context);
      expect(f.displayed).not.toHaveBeenCalled();
    },
  );
});

describe("current POI art top", () => {
  it("combines the highest emitted layer and discards stale frames", () => {
    const scene = {};
    const flight = {};
    beginPoiArtFrame(scene, flight);
    recordPoiArtTop(scene, "seed-cloud", 156.75);
    recordPoiArtTop(scene, "seed-cloud", 172.55);
    recordPoiArtTop(scene, "missing", Infinity);
    expect(poiArtTops(scene, flight)?.get("seed-cloud")).toBe(156.75);
    expect(poiArtTops(scene, flight)?.has("missing")).toBe(false);
    expect(poiArtTops(scene, {})).toBeUndefined();
    beginPoiArtFrame(scene, flight);
    recordPoiArtTop(scene, "seed-cloud", 172.55);
    expect(poiArtTops(scene, flight)?.get("seed-cloud")).toBe(172.55);
  });

  it("measures only requested sprite layers and shares the highest top with subsequent readers", () => {
    const scene = {};
    const flight = {};
    const lower = vi.fn(() => 148);
    const higher = vi.fn(() => 128);
    const unrelated = vi.fn(() => 40);
    beginPoiArtFrame(scene, flight);
    recordTargetArtLayer(scene, "station:0,0", lower);
    recordTargetArtLayer(scene, "station:0,0", higher);
    recordTargetArtLayer(scene, "enemy:1", unrelated);
    expect(poiArtTops(scene, flight, ["station:0,0"])?.get("station:0,0")).toBe(128);
    expect(poiArtTops(scene, flight, ["station:0,0"])?.get("station:0,0")).toBe(128);
    expect(lower).toHaveBeenCalledTimes(1);
    expect(higher).toHaveBeenCalledTimes(1);
    expect(unrelated).not.toHaveBeenCalled();
  });

  it("uses the primitive's stroke top and keeps knowledge acknowledgment independently covered", () => {
    const { context, displayed } = fixture();
    const flight = context.model.state.flight!;
    beginPoiArtFrame(context, flight);
    context.settingsOpen = true;
    acknowledgePrimitiveTarget(
      context,
      { alpha: 1, visible: true },
      {
        center: { x: 360, y: 180 },
        filled: false,
        height: 36,
        kind: "ellipse",
        strokeWidth: 1,
        width: 36,
      },
      "landmark:1:30",
    );
    expect(poiArtTops(context, flight)?.get("landmark:1:30")).toBe(161.5);
    expect(displayed).not.toHaveBeenCalled();
  });
});
