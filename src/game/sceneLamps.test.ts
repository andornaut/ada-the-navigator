import { expect, it, vi } from "vitest";

import { readLampLight } from "../art/index.ts";
import { ANDROMEDA_LAMPS, ANDROMEDA_LOST_SHIPS } from "../data/andromeda.ts";
import type { Vec } from "../data/types.ts";
import { laneLamps } from "../model/andromeda/index.ts";
import { besideLostShip, besideNextLamp, searching } from "../testing/andromedaStory.fixture.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { drawLampLights } from "./sceneWorld.ts";

vi.mock("phaser", () => ({ Math: { Vector2: class {} } }));
vi.mock("./sceneHud.ts", () => ({ keylineSprite: () => {} }));
vi.mock("./sceneObjects.ts", () => ({}));
vi.mock("./sceneSprites.ts", () => ({}));

const { lampLight: link } = GALAXY_MANIFESTS.get(5)!.links;
const light = readLampLight(publicJson(link!))!;

it("reads the light's edge as marks on the projected ground at the light's radius", () => {
  expect(light.marks).toHaveLength(24);
  for (const { fill, rim } of light.marks) {
    const [x, y] = [0, 1].map((axis) =>
      [0, 2, 4, 6].reduce((sum, corner) => sum + fill[corner + axis]! / 4, 0),
    ) as [number, number];
    expect(Math.hypot((x + 2 * y) / 2, (2 * y - x) / 2)).toBeCloseTo(ANDROMEDA_LAMPS.light);
    expect(rim).toHaveLength(8);
  }
  expect(readLampLight({ version: 2 })).toBeUndefined();
});

it("draws the edge of a lit lamp's light and none for a dark lamp", () => {
  const model = searching();
  besideLostShip(model, ANDROMEDA_LOST_SHIPS[0]);
  model.interact();
  model.choose("continue");
  besideNextLamp(model);
  const flight = model.state.flight!;
  const ink = { fillStyle: vi.fn(), fillTriangle: vi.fn() };
  const project = (point: Vec) => {
    const [x, y] = [point.x - flight.player.x, point.y - flight.player.y];
    return { x: 360 + x - y, y: 180 + (x + y) / 2 };
  };
  const draw = () => {
    ink.fillTriangle.mockClear();
    drawLampLights(
      { ink, lampLight: light, project } as unknown as Parameters<typeof drawLampLights>[0],
      flight,
    );
    return ink.fillTriangle.mock.calls.length;
  };
  expect(draw()).toBe(0);
  model.interact();
  expect(laneLamps(flight)[0]).toMatchObject({ lit: true });
  const drawn = draw();
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThanOrEqual(24 * 4);
});
