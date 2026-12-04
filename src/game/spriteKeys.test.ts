import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import {
  beaconKey,
  hubBayKey,
  hubBuoyKey,
  hubStoryKey,
  partKey,
  SPRITE_PART_SEPARATOR,
  spriteOwner,
  staleSpriteKeys,
} from "../art/spriteKeys.ts";
import { CONTENT } from "../data/content.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import { createFlight, stepFlight, useEncounterRandom } from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { storyShips } from "../model/storyShips.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { activateCartwheelHubFixture } from "../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { CORE_MANIFEST } from "../testing/publicArt.ts";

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
    useEncounterRandom(flight, randomStream(18, "encounters"));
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

  it("owns an extra sprite by the id before the first part separator", () => {
    expect(spriteOwner(beaconKey("holodisk"))).toBe("holodisk");
    expect(spriteOwner(hubStoryKey("hub", "visitor-1"))).toBe("hub");
    expect(spriteOwner(partKey(partKey("phantomAlly:pip", "departure"), "jump:a"))).toBe(
      "phantomAlly:pip",
    );
    // An object id may hold #, as a rolled pack member's does, and still owns its sprites.
    expect(spriteOwner(partKey("pack:10,3#0:0", "1:engine"))).toBe("pack:10,3#0:0");
    expect(spriteOwner("growers")).toBe("growers");
  });
});

describe("the sprite part separator", () => {
  const printable = /^[\x20-\x7e]+$/u;

  it("lies outside printable ASCII, which every flight object id in each galaxy keeps to", () => {
    expect(printable.test(SPRITE_PART_SEPARATOR)).toBe(false);
    for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [1, 2, 3, 4, 5, 6];
      model.startGalaxy(galaxy);
      const flight = model.state.flight!;
      // A few rolled cells away from the launch as well as what the launch loads.
      for (const player of [
        { x: 15000, y: 3000 },
        { x: -9000, y: 12000 },
      ]) {
        flight.player = player;
        stepFlight(
          CONTENT,
          1 / 60,
          { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false },
          flight,
        );
        const ids = flight.objects.map(({ id }) => id);
        expect(ids.filter((id) => !printable.test(id))).toEqual([]);
      }
    }
  });

  it("appears in no content, art manifest or source file but the sprite key module", () => {
    expect(JSON.stringify(CONTENT)).not.toContain(SPRITE_PART_SEPARATOR);
    expect(JSON.stringify(CORE_MANIFEST)).not.toContain(SPRITE_PART_SEPARATOR);
    const root = fileURLToPath(new URL("../", import.meta.url));
    const sources = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.ts$/u.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name));
    expect(sources.length).toBeGreaterThan(100);
    // The character itself or its escape.
    const holders = sources.filter((path) => {
      const text = readFileSync(path, "utf8");
      return (
        !path.endsWith(join("art", "spriteKeys.ts")) &&
        (text.includes(SPRITE_PART_SEPARATOR) || /\\(?:u001f|u\{0*1f\}|x1f)/iu.test(text))
      );
    });
    expect(holders).toEqual([]);
    // No scene file builds an object sprite or hit flash key by hand.
    const handBuilt = sources.filter(
      (path) =>
        !path.endsWith(".test.ts") &&
        /(?:objectSprite\(\s*scene,\s*|hitFlashes\.observe\(\s*)`[^`]*#/u.test(
          readFileSync(path, "utf8"),
        ),
    );
    expect(handBuilt).toEqual([]);
  });
});
