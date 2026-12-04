import { beforeEach, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { enemyCatalog } from "../../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { Vec } from "../../data/types.ts";
import { createEnemy } from "../ai/index.ts";
import { outlineContact } from "../convex.ts";
import * as body from "../enemyBody.ts";
import { impactEntry, impactSurface } from "../projectileImpact.ts";
import { direction } from "../shipPhysics.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";
import { createUnpopulatedFlight } from "./index.ts";
import { projectileContact } from "./projectileContact.ts";

vi.mock("../enemyBody.ts", async (original) => {
  const actual = await original<typeof import("../enemyBody.ts")>();
  return {
    ...actual,
    enemyHull: vi.fn(actual.enemyHull),
    enemyPartOutline: vi.fn(actual.enemyPartOutline),
  };
});

const scenery = { drawnOf: () => null, frameOf: () => 0 };

/** The contact as resolved before the outline set was shared: rebuilt at every sample. */
function rebuiltContact(
  flight: FlightState,
  object: SpaceObject,
  point: Vec,
  radius: number,
  from: Vec,
  part?: string,
): Vec {
  const position = ROUTE_POSITION[flight.galaxy];
  const contactAt = (at: Vec) => {
    const local = worldPoint(flightWorldContext(flight), object, at);
    const enemy = object.enemy!;
    for (const outline of [
      ...(part ? [body.enemyPartOutline(position, enemy, part)] : []),
      body.enemyHull(enemy, position),
      ...enemy.hardpoints.map((hardpoint) => body.enemyPartOutline(position, enemy, hardpoint.id)),
    ]) {
      const contact = outline && outlineContact(outline, object, local, radius);
      if (contact) {
        return contact;
      }
    }
    return null;
  };
  const at = impactEntry(
    (sample) => contactAt(sample) !== null,
    worldPoint(flightWorldContext(flight), point, from),
    point,
  );
  const contact = contactAt(at);
  if (contact) {
    return impactSurface({ contact, projected: false, radius }, at);
  }
  const image = worldPoint(flightWorldContext(flight), at, object);
  const normal = direction({ x: at.x - image.x, y: at.y - image.y });
  return { x: image.x + normal.x * object.radius, y: image.y + normal.y * object.radius };
}

function frigate() {
  const flight = createUnpopulatedFlight(CONTENT, 1, 123);
  const enemy = createEnemy(
    enemyCatalog.frigate,
    { archetype: "frigate", id: "frigate", packId: null, phase: 0 },
    { x: 400, y: 300 },
  );
  enemy.facing = { x: 0.6, y: -0.8 };
  const object: SpaceObject = {
    enemy,
    hp: enemy.hp,
    id: enemy.id,
    kind: "enemy",
    radius: 30,
    x: 400,
    y: 300,
  };
  flight.objects = [object];
  return { enemy, flight, object };
}

beforeEach(() => {
  vi.mocked(body.enemyHull).mockClear();
  vi.mocked(body.enemyPartOutline).mockClear();
});

it("builds the ordered outline set once per contact evaluation with unchanged results", () => {
  const { enemy, flight, object } = frigate();
  expect(enemy.hardpoints.length).toBeGreaterThan(1);
  const struck = enemy.hardpoints[1]!.id;
  const cases: [Vec, Vec, number, string | undefined][] = [];
  for (let heading = 0; heading < 16; heading++) {
    const angle = (heading / 16) * Math.PI * 2;
    const from = { x: 400 + Math.cos(angle) * 160, y: 300 + Math.sin(angle) * 160 };
    for (const radius of [3, 8]) {
      cases.push(
        [{ x: 400, y: 300 }, from, radius, undefined],
        [{ x: 402, y: 297 }, from, radius, struck],
      );
    }
  }
  for (const [point, from, radius, part] of cases) {
    const expected = rebuiltContact(flight, object, point, radius, from, part);
    vi.mocked(body.enemyHull).mockClear();
    vi.mocked(body.enemyPartOutline).mockClear();
    expect(projectileContact(scenery, flight, object, point, radius, from, part)).toEqual(expected);
    // One hull and one outline per hardpoint, plus the struck part first: not one set per sample.
    expect(body.enemyHull).toHaveBeenCalledTimes(1);
    expect(body.enemyPartOutline).toHaveBeenCalledTimes(enemy.hardpoints.length + (part ? 1 : 0));
  }
});
