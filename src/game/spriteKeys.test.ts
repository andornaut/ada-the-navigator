import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import {
  BEACON_SUFFIX,
  hubBayKey,
  hubBuoyKey,
  hubStoryKey,
  partKey,
  spriteOwner,
  staleSpriteKeys,
} from "../art/spriteKeys.ts";
import { CONTENT } from "../data/content.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import { createFlight, stepFlight, useEncounterRandom } from "../model/flight/index.ts";
import { GameModel } from "../model/game.ts";
import { storyShips } from "../model/storyShips.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { activateCartwheelHubFixture } from "../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";

describe("object sprite keys", () => {
  it("keeps the hub's bay, buoys and story craft through the update's cleanup", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2];
    model.startGalaxy(2);
    const flight = model.state.flight!;
    const hub = activateCartwheelHubFixture(CONTENT, model);
    // Every craft the scenes draw: the waiting pair, and the blocking scene's cast.
    const ships = [
      ...storyShips(hub, { stage: 2 }, { bay: false, noses: {} }, undefined, 0),
      ...storyShips(
        hub,
        { stage: 2 },
        { bay: false, noses: {} },
        { at: 0, id: "blocked", lineDue: false },
        1,
      ),
    ];
    expect(ships.length).toBeGreaterThan(0);
    const keys = [
      hubBayKey(hub.id),
      ...Object.keys(CARTWHEEL_STORY_SHIPS.buoys).map((group) => hubBuoyKey(hub.id, group)),
      ...ships.map((ship) => hubStoryKey(hub.id, ship.id)),
    ];
    const active = new Set(flight.objects.map((object) => object.id));
    expect(staleSpriteKeys(active, keys)).toEqual([]);
    active.delete(hub.id);
    expect(staleSpriteKeys(active, keys)).toEqual(keys);
  });

  it("keeps every streamed enemy's hull and part sprites through the update's cleanup", () => {
    // Ambient packs roll as Ada nears their cell and roll afresh after a stream-out.
    const flight = createFlight(CONTENT, 5, 23, { known: [] });
    useEncounterRandom(flight, randomStream(7, "encounters"));
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const step = () => stepFlight(CONTENT, 1 / 60, idle, flight);
    const check = (stage: string) => {
      const enemies = flight.objects.filter((object) => object.kind === "enemy");
      expect(enemies.some((object) => object.enemy?.packId?.startsWith("pack:"))).toBe(true);
      const active = new Set(flight.objects.map((object) => object.id));
      for (const { id } of enemies) {
        // The hull sprite and a hardpoint part's, keyed as drawEnemySprite keys them.
        const part = partKey(id, "1:engine");
        expect({ id, owner: spriteOwner(part), stage }).toEqual({ id, owner: id, stage });
        expect({ id, stage, stale: staleSpriteKeys(active, [id, part]) }).toEqual({
          id,
          stage,
          stale: [],
        });
      }
    };
    const home = { x: 15000, y: 3000 };
    flight.player = { ...home };
    step();
    check("rolled");
    flight.player = { x: home.x + 20000, y: home.y };
    step();
    flight.player = { ...home };
    step();
    check("rolled again after a stream-out");
  });

  it("owns an extra sprite by the id before its first #", () => {
    expect(spriteOwner(`holodisk${BEACON_SUFFIX}`)).toBe("holodisk");
    expect(spriteOwner(hubStoryKey("hub", "visitor-1"))).toBe("hub");
    expect(spriteOwner("growers")).toBe("growers");
  });
});
