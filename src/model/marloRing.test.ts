import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import {
  gameplayDoc,
  markdownSection,
  markdownTable,
  namedRow,
  tableRecords,
} from "../testing/markdownTable.ts";
import { ASTEROID_SHAPES, placementRadius } from "./asteroids.ts";
import { partsReach, worldParts } from "./convex.ts";
import { enemyPhysicalBody } from "./enemyBody.ts";
import { GameModel } from "./game/gameModel.ts";
import { SceneryFrames } from "./sceneryFrames.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const RING = CONTENT.tuning.whaleDebris;
const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const ringed = ({ id }: SpaceObject) => id.startsWith("whale-debris:");
const ringOf = (flight: FlightState) => flight.objects.filter(ringed);
const whaleOf = (flight: FlightState) => flight.objects.find(({ id }) => id === "whale")!;

function launch(seed: number): GameModel {
  seedLaunches(seed * 7907);
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(3);
  model.step(0.01, IDLE);
  return model;
}

/** Only Marlo and the rocks round him, with Ada at `distance` from him along world `angle`. */
function alone(flight: FlightState, angle: number, distance: number): void {
  const whale = whaleOf(flight);
  flight.objects = flight.objects.filter((o) => o === whale || ringed(o));
  flight.player = {
    x: whale.x + Math.cos(angle) * distance,
    y: whale.y + Math.sin(angle) * distance,
  };
  flight.velocity = { x: 0, y: 0 };
}

describe("the rocks round Marlo", () => {
  it("take Art's places and Gameplay's hits", () => {
    const art = readFileSync(new URL("../../art/whirlpool.md", import.meta.url), "utf8");
    const rows = tableRecords(
      markdownTable(markdownSection(art, "## Marlo's rocks"), "Rock", "Angle"),
    );
    expect(
      RING.map(({ angle, asteroid, distance, frame }) => [asteroid, angle, distance, frame]),
    ).toEqual(
      rows.map(({ Angle, Distance, Frame, Rock }) => [
        Rock!.replaceAll("`", ""),
        Number(Angle),
        Number(Distance),
        Number(Frame),
      ]),
    );
    const value = (name: string) => Number(namedRow(gameplayDoc("rules.md"), name).Value);
    for (const [size, count, hits] of [
      ["large", "Large stone rocks around the whale", "HP of each large rock"],
      ["medium", "Medium stone rocks between them", "HP of each medium rock"],
    ] as const) {
      const rocks = RING.filter(({ asteroid }) => ASTEROID_SHAPES.get(asteroid)!.size === size);
      expect(rocks).toHaveLength(value(count));
      expect(new Set(rocks.map(({ hp }) => hp))).toEqual(new Set([value(hits)]));
    }
  });

  it("hold their frame and place at any time and motion setting", () => {
    const model = launch(2);
    const flight = model.state.flight!;
    const frames = new SceneryFrames();
    const placed = structuredClone(ringOf(flight));
    for (const time of [0, 7, 90]) {
      for (const reduced of [false, true]) {
        const shown = ringOf(flight).map((rock) =>
          frames.frame({ galaxy: 3, seed: flight.seed, time }, reduced, rock),
        );
        expect(shown).toEqual(RING.map(({ frame }) => frame));
      }
    }
    for (let step = 0; step < 40; step++) {
      model.step(0.05, IDLE);
    }
    expect(ringOf(flight)).toEqual(placed);
  });

  it("stand clear of everything else on eight seeds", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const model = launch(seed);
      const flight = model.state.flight!;
      const whale = whaleOf(flight);
      const world = flightWorldContext(flight);
      // The flight's start, then the space round Marlo once Ada is near enough to load it.
      for (const near of [false, true]) {
        if (near) {
          flight.player = { x: whale.x + 600, y: whale.y };
          model.step(0.01, IDLE);
        }
        const ring = ringOf(flight);
        expect(ring).toHaveLength(RING.length);
        for (const object of [...flight.objects, ...Object.values(flight.world.notables)]) {
          if (!object || object === whale || ringed(object) || object.hp <= 0) {
            continue;
          }
          const body = object.enemy && enemyPhysicalBody(3, object.enemy);
          const reach = body ? partsReach(worldParts(body)) : placementRadius(object);
          for (const rock of ring) {
            expect(
              worldDistance(world, rock, object) - reach - placementRadius(rock),
              `seed ${seed}: ${object.id} and ${rock.id}`,
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("break to shots from outside, and Marlo is in Use range once they are gone", () => {
    const model = launch(3);
    const flight = model.state.flight!;
    RING.forEach(({ angle }, index) => {
      alone(flight, angle, 330);
      const id = `whale-debris:${index}`;
      for (let shot = 0; shot < 60 && flight.objects.some((o) => o.id === id); shot++) {
        flight.velocity = { x: 0, y: 0 };
        model.step(0.05, { ...IDLE, aim: { x: -Math.cos(angle), y: -Math.sin(angle) } });
      }
      expect(flight.objects.some((o) => o.id === id)).toBe(false);
    });
    expect(ringOf(flight)).toEqual([]);
    expect(model.state.progress[3].stage).toBe(2);
    alone(flight, 0, CONTENT.tuning.talkRange - 10);
    model.step(0.01, IDLE);
    expect(model.contextAction).toBe("talk");
  });

  it("let Ada in through a gap and out again", () => {
    const model = launch(3);
    const flight = model.state.flight!;
    const whale = whaleOf(flight);
    const away = () => worldDistance(flightWorldContext(flight), flight.player, whale);
    const gap = (RING[0]!.angle + RING[1]!.angle) / 2;
    alone(flight, gap, 240);
    const fly = (sign: number, done: () => boolean) => {
      for (let step = 0; step < 300 && !done(); step++) {
        flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
        model.step(0.02, { ...IDLE, move: { x: sign * Math.cos(gap), y: sign * Math.sin(gap) } });
      }
      expect(done()).toBe(true);
    };
    fly(-1, () => away() < 75);
    fly(1, () => away() > 235);
    expect(ringOf(flight)).toHaveLength(RING.length);
  });

  it("stay as saved, the earlier ring of three included", () => {
    const model = launch(4);
    const flight = model.state.flight!;
    const whale = whaleOf(flight);
    flight.objects = flight.objects.filter((o) => o.id !== "whale-debris:0");
    ringOf(flight)[0]!.hp = 1;
    const cleared = structuredClone(ringOf(flight));
    const continued = relaunch(CONTENT, model.save());
    continued.step(0.01, IDLE);
    expect(ringOf(continued.state.flight!)).toEqual(cleared);

    const earlier = [1, 2, 3].map((n, index) => ({
      asteroid: `asteroid-m${n}`,
      hp: 3,
      id: `whale-debris:${index}`,
      kind: "debris" as const,
      radius: ASTEROID_SHAPES.get(`asteroid-m${n}`)!.radius,
      x: whale.x + Math.cos((index * Math.PI * 2) / 3) * 92,
      y: whale.y + Math.sin((index * Math.PI * 2) / 3) * 92,
    }));
    flight.objects = [...flight.objects.filter((o) => !ringed(o)), ...earlier];
    const old = relaunch(CONTENT, model.save());
    old.step(0.01, IDLE);
    expect(ringOf(old.state.flight!)).toEqual(earlier);
    old.state.flight!.dangerFor = 0;
    old.returnHome();
    old.state.dialogue = null;
    old.startGalaxy(3);
    old.step(0.01, IDLE);
    expect(ringOf(old.state.flight!).map(({ asteroid }) => asteroid)).toEqual(
      RING.map(({ asteroid }) => asteroid),
    );
  });
});
