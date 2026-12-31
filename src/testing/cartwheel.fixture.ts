import { CARTWHEEL_CLAIM } from "../data/capitalBosses.ts";
import { friendOfferContext } from "../data/friendStories/index.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber, GameContent, Vec } from "../data/types.ts";
import { capitalBossActor } from "../model/capitalBossEncounter.ts";
import { cartwheelApproachWaypoint } from "../model/cartwheel/approach/index.ts";
import { outlineContact, worldParts } from "../model/convex.ts";
import { enemyHull, enemyPartOutline } from "../model/enemyBody.ts";
import { hit } from "../model/flight/hitResolution.ts";
import type { GameModel } from "../model/game/gameModel.ts";
import { readyHubDockingScene } from "../model/game/stationVisits.ts";
import { worldRecordObjectRemoval, worldSyncFlightRegion } from "../model/geography.ts";
import { stationPopulationObjects } from "../model/hostileStations/index.ts";
import { HUB_STATION } from "../model/stations/index.ts";
import type { FlightState, SpaceObject } from "../model/types.ts";
import { flightWorldContext, worldDelta } from "../model/world/index.ts";
import { endArrivalGrace } from "./arrivalGrace.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** Test support: exercise actual intro admission, retaining the authored guard for combat assertions. */
export function activateCartwheelHubFixture(content: GameContent, model: GameModel): SpaceObject {
  const flight = model.state.flight;
  if (!flight || flight.galaxy !== 2 || model.state.dialogue || model.state.docked) {
    throw new Error("Cartwheel admission requires an active unobstructed flight");
  }
  flight.freshDistance = Math.max(flight.freshDistance, content.tuning.introFreshDistance);
  model.step(1 / 60, idle);
  const hub = stationPopulationObjects(flight).find(
    (object) => object.kind === "destination" && object.id === HUB_STATION,
  );
  if (!hub) {
    throw new Error(
      "Actual Cartwheel intro did not admit the hub; configure story state before launch",
    );
  }
  return hub;
}

/** Test support: visit the real hub and defeat its approach guard through canonical hull damage. */
export function visitCartwheelHubFixture(content: GameContent, model: GameModel): SpaceObject {
  const hub = activateCartwheelHubFixture(content, model);
  const flight = model.state.flight!;
  flight.player = { x: hub.x, y: hub.y };
  flight.velocity = { x: 0, y: 0 };
  model.step(1 / 60, idle);
  const guard = stationPopulationObjects(flight).find((object) => object.routeId === HUB_STATION);
  if (!guard?.enemy) {
    throw new Error("Expected the actual Cartwheel approach capital before friendly interaction");
  }
  hit(content, guard.enemy.hp, null, guard, flight, []);
  model.step(1 / 60, idle);
  return hub;
}

/** Test support: complete the first hosted Hub exchange and leave the berth for flight controls. */
export function completeCartwheelHubIntroductionFixture(model: GameModel): void {
  model.state.flight!.dangerFor = 0;
  model.interact();
  const intro = model.stationTalk?.panel;
  if (intro?.context !== "hub") {
    throw new Error("Expected the authored Hub introduction in station Talk");
  }
  model.chooseStationTalk(intro, "continue");
  model.undock();
}

/** Test support: a point on a ship's hull that no hardpoint covers. */
function hullImpact(galaxy: GalaxyNumber, actor: SpaceObject): Vec {
  const position = ROUTE_POSITION[galaxy];
  const enemy = actor.enemy!;
  const parts = enemy.hardpoints.map(({ id }) => enemyPartOutline(position, enemy, id));
  const point = worldParts(enemyHull(enemy, position)!)
    .map((polygon) =>
      polygon.reduce(
        (point, vertex) => ({
          x: point.x + vertex.x / polygon.length,
          y: point.y + vertex.y / polygon.length,
        }),
        { x: actor.x, y: actor.y },
      ),
    )
    .find((point) =>
      parts.every((part) => !part || outlineContact(part, actor, point, 8) === null),
    );
  if (!point) {
    throw new Error("Expected an uncovered hull point");
  }
  return point;
}

/** Test support: a shot that hits a ship's hull on the next step. */
export function shootHull(flight: FlightState, actor: SpaceObject, damage: number): void {
  flight.shots.push({
    ...hullImpact(flight.galaxy, actor),
    damage,
    enemy: false,
    hitIds: flight.objects.filter((object) => object !== actor).map(({ id }) => id),
    id: "claim-hull",
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
  });
}

/** Test support: beat a placed boss through canonical hull damage, then return to where Ada was. */
export function beatBossFixture(content: GameContent, id: string, model: GameModel): void {
  const flight = model.state.flight!;
  const world = flightWorldContext(flight);
  const from = { ...flight.player };
  const boss = capitalBossActor(flight, id);
  if (!boss) {
    throw new Error(`Expected the placed boss ${id}`);
  }
  flight.player = { x: boss.x + 300, y: boss.y };
  flight.velocity = { x: 0, y: 0 };
  worldSyncFlightRegion(world, content, flight);
  for (const escort of flight.objects.filter(({ enemy }) => enemy?.escortOf === id)) {
    worldRecordObjectRemoval(world, content, escort, flight);
    flight.objects = flight.objects.filter((object) => object !== escort);
  }
  const loaded = flight.objects.find((object) => object.id === id)!;
  shootHull(flight, loaded, 1000);
  model.step(0.000001, idle);
  if (!model.flightEvents.some((event) => event.type === "enemyDestroyed" && event.id === id)) {
    throw new Error(`Expected the boss ${id} beaten`);
  }
  flight.player = from;
  flight.dangerFor = 0;
  flight.shots = [];
  flight.mines = [];
  worldSyncFlightRegion(world, content, flight);
}

/** Test support: end Ada's arrival grace and beat the Outrigger Carrier (beatBossFixture). */
export function beatCarrierFixture(content: GameContent, model: GameModel): void {
  endArrivalGrace(model.state.flight!);
  beatBossFixture(content, CARTWHEEL_CLAIM.id, model);
}

/** Test support: answers Not now to the friend's story, where the hub's Talk tab offers it. */
export function declineFriendStory(model: GameModel): void {
  const panel = model.stationTalk?.panel;
  if (panel?.context === friendOfferContext(2)) {
    model.chooseStationTalk(panel, "skip");
  }
}

/** Test support: dock at the hub if need be and press Quartz's ore button, staying docked. */
export function giveHubOreFixture(model: GameModel): void {
  if (!model.state.docked) {
    model.interact();
  }
  declineFriendStory(model);
  if (model.stationTalk?.panel?.finished) {
    model.closeStationTalk();
  }
  const panel = model.stationTalk?.panel;
  if (!panel?.choices.some(({ id }) => id === "giveOre")) {
    throw new Error("Expected Quartz to offer the ore button");
  }
  model.chooseStationTalk(panel, "giveOre");
}

/**
 * Test support: fly to the current approach waypoint using ordinary movement inputs, and at the
 * hub wait for the ships that fly along to dock.
 */
export function flyCartwheelApproachFixture(model: GameModel): void {
  const flight = model.state.flight!;
  const phase = flight.storyScene?.approach?.phase;
  const world = flightWorldContext(flight);
  for (let frame = 0; frame < 900; frame++) {
    const target = cartwheelApproachWaypoint(flight);
    if (flight.storyScene?.approach?.phase === "arrived" && !readyHubDockingScene(model.state)) {
      model.step(1 / 60, idle);
      continue;
    }
    if (!target || flight.storyScene?.approach?.phase !== phase) {
      return;
    }
    const delta = worldDelta(world, flight.player, target);
    const distance = Math.hypot(delta.x, delta.y);
    const move = distance > 0 ? { x: delta.x / distance, y: delta.y / distance } : idle.move;
    model.step(1 / 60, { ...idle, move, throttle: 0.45 });
  }
  throw new Error(`Cartwheel did not reach the ${phase} approach waypoint`);
}
