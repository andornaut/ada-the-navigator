import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { enemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import { definitionSpeed, npcWeaponAt, WEAPON_CATALOG } from "../data/weaponCatalog.ts";
import { createEnemy } from "./ai/index.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { rotatePhantomAllies } from "./phantom/allies/index.ts";
import type { GalaxyProgress } from "./types.ts";
const progress: GalaxyProgress = {
  charted: [],
  deposited: 0,
  destroyedEnemies: 0,
  discoveries: 0,
  donated: {},
  explored: "",
  greetings: {},
  holodisk: false,
  introduced: false,
  known: [],
  opened: false,
  questComplete: false,
  questItem: null,
  resolved: false,
  revealed: [],
  stage: 0,
  stations: [],
};

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function empty() {
  const flight = createFlight(CONTENT, 1, 1234, progress);
  flight.objects = [];
  flight.player = { x: 100, y: 100 };
  flight.facing = { x: 1, y: 0 };
  return flight;
}
describe("actual projectile launch integration", () => {
  it.each([
    ["forward", { x: 120, y: 0 }],
    ["backward", { x: -120, y: 0 }],
    ["strafe", { x: 0, y: 120 }],
    ["stationary", { x: 0, y: 0 }],
  ])("uses Ada's current %s flight velocity after movement", (_, velocity) => {
    const flight = empty();
    flight.velocity = velocity;
    stepFlight(CONTENT, 0.001, { ...idle, fire: true }, flight);
    const shot = flight.shots.find((shot) => !shot.enemy)!;
    expect(shot).toBeDefined();
    const speed = CONTENT.tuning.flight.projectileSpeed * WEAPON_CATALOG.laser[0].speedRatio;
    expect(shot.velocity.x).toBeCloseTo(flight.facing.x * speed + flight.velocity.x);
    expect(shot.velocity.y).toBeCloseTo(flight.facing.y * speed + flight.velocity.y);
    const snapshot = { life: shot.life, velocity: { ...shot.velocity }, x: shot.x, y: shot.y };
    flight.velocity = { x: -170, y: 83 };
    stepFlight(
      CONTENT,
      0.02,
      { ...idle, aim: { x: 0, y: -1 }, fire: false, move: { x: -1, y: 0.3 } },
      flight,
    );
    expect(shot.velocity).toEqual(snapshot.velocity);
    expect(shot.x - snapshot.x).toBeCloseTo(snapshot.velocity.x * 0.02);
    expect(shot.y - snapshot.y).toBeCloseTo(snapshot.velocity.y * 0.02);
    expect(shot.life).toBeCloseTo(snapshot.life - 0.02);
  });
  it("adds an ally's own velocity to its shot, never Ada's, and flies it at the target", () => {
    const flight = empty();
    flight.velocity = { x: 111, y: -73 };
    flight.phantom = {
      allies: rotatePhantomAllies(
        [{ behavior: "escort", galaxy: 1, id: "clover", radius: 20 }],
        0,
        { facing: flight.facing, player: { x: 150, y: 100 } },
      ),
      allyTurn: 0,
      blockades: {},
      chatter: [],
      disabledCued: false,
      enemyIds: [],
      phase: "waves",
      resolvedIds: [],
      wave: 0,
      waypoint: { x: 0, y: 0 },
    };
    flight.objects.push({
      enemy: createEnemy(
        enemyDefinition(1, "retaliator"),
        { archetype: "retaliator", id: "enemy:target", packId: null, phase: 0 },
        { x: 300, y: 100 },
      ),
      hp: 20,
      id: "enemy:target",
      kind: "enemy",
      radius: 14,
      x: 300,
      y: 100,
    });
    const ally = flight.phantom.allies[0]!;
    ally.velocity = { x: 40, y: 90 };
    stepFlight(CONTENT, 0.001, idle, flight);
    const shot = flight.shots.find((shot) => !shot.enemy)!;
    expect(shot).toBeDefined();
    // Without the ally's velocity, the shot flies at an ally's Laser speed.
    expect(
      Math.hypot(shot.velocity.x - ally.velocity.x, shot.velocity.y - ally.velocity.y),
    ).toBeCloseTo(definitionSpeed(npcWeaponAt("laser", enemyWeaponLevel(flight.galaxy))));
    const line = { x: 300 - ally.x, y: 100 - ally.y };
    expect(Math.atan2(shot.velocity.y, shot.velocity.x)).toBeCloseTo(Math.atan2(line.y, line.x), 3);
  });
});
