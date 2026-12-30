import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_LAMPS,
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  LAMP_LIT_CUE,
  LAMP_PROMPTS,
} from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { DESTINATION_EXCLUSION_RADIUS, TALK_RANGE } from "../data/ranges.ts";
import { SCREEN } from "../data/screen.ts";
import { STORY_DRAWN_HALF } from "../data/storyShips.ts";
import type { Vec } from "../data/types.ts";
import { restoreSave } from "../saving/index.ts";
import {
  besideLostShip,
  besideNextLamp,
  lightLane,
  searching,
} from "../testing/andromedaStory.fixture.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch } from "../testing/launch.ts";
import { flyingPip, followingLostShip, laneLamps, nextLamp } from "./andromeda/index.ts";
import { lampLights, laneHome } from "./andromeda/lamps/index.ts";
import { pipPartsPost } from "./andromeda/places/index.ts";
import { validAndromedaProgress } from "./andromeda/state/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import {
  clearOf,
  generateChunksAround,
  placedDestination,
  syncFlightRegion,
} from "./flight/index.ts";
import { adaProtected } from "./flight/lifecycle.ts";
import { shipInView } from "./friendlyFlight.ts";
import type { GameModel } from "./game/gameModel.ts";
import { flightStationContext, settlementsNear, worldStationsNear } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "./world/index.ts";

const [first, second] = ANDROMEDA_LOST_SHIPS;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const progressOf = (model: GameModel) => model.state.progress[5];
const flightOf = (model: GameModel) => model.state.flight!;
const laneOf = (flight: FlightState, ship: string) =>
  laneLamps(flight).filter((lamp) => lamp.ship === ship);
const apart = (flight: FlightState, a: Vec, b: Vec) =>
  worldDistance(flightWorldContext(flight), a, b);

/** The talk with a lost ship is over and its lamps are dark. */
function underWay(seed?: number): GameModel {
  const model = searching(seed);
  besideLostShip(model, first);
  model.interact();
  model.choose("continue");
  return model;
}

/** Ada at rest at an offset from a point, with the flight's region loaded there. */
function moveAda(model: GameModel, { x, y }: Vec): void {
  const flight = flightOf(model);
  flight.player = { x, y };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
}

describe("Andromeda's lamp lanes", () => {
  it.each(Array.from({ length: 16 }, (_, index) => 100 + index * 37))(
    "stand clear, in view and evenly on seed %i",
    (seed) => {
      const model = searching(seed);
      const flight = flightOf(model);
      const world = flightWorldContext(flight);
      const sites = progressOf(model).requiredSites!;
      const { clearance, count, guard, light } = ANDROMEDA_LAMPS;
      for (const ship of ANDROMEDA_LOST_SHIPS) {
        const lamps = laneOf(flight, ship);
        expect(lamps.length).toBeGreaterThanOrEqual(count[0]);
        expect(lamps.length).toBeLessThanOrEqual(count[1]);
        const start = worldDelta(world, sites[ship]!, lamps[0]!);
        expect(Math.hypot(start.x, start.y)).toBeCloseTo(ANDROMEDA_LAMPS.first);
        expect(Math.abs(start.x + start.y) / 2).toBeLessThan(SCREEN.height / 2);
        expect(apart(flight, lamps.at(-1)!, laneHome(flight, ship)!)).toBeLessThan(900);
        for (const [index, lamp] of lamps.entries()) {
          const station = ECONOMY.station.exclusionRadius + clearance;
          expect(
            worldStationsNear(flightStationContext(flight), ECONOMY, 5, station - 1, lamp),
          ).toEqual([]);
          const outpost = DESTINATION_EXCLUSION_RADIUS + clearance;
          expect(settlementsNear(world, ECONOMY, outpost - 1, lamp)).toEqual([]);
          expect(apart(flight, lamp, sites[ANDROMEDA_PLACES.beacon]!)).toBeGreaterThanOrEqual(
            light,
          );
          if (ship === first) {
            expect(apart(flight, lamp, sites[second]!)).toBeGreaterThanOrEqual(guard);
          }
          for (const other of lamps.slice(0, index)) {
            expect(apart(flight, lamp, other)).toBeGreaterThanOrEqual(light);
          }
        }
      }
    },
  );

  it("keeps every generated rock clear of the lamps", () => {
    const flight = flightOf(searching(137));
    for (const lamp of laneLamps(flight)) {
      generateChunksAround(CONTENT, lamp, flight);
      expect(
        flight.objects.filter(
          (object) =>
            object.kind === "rock" &&
            !object.orbit &&
            !clearOf(flight, ANDROMEDA_LAMPS.clearance - 1, lamp, object),
        ),
      ).toEqual([]);
    }
  });

  it("lights in order with Use, in danger too, while the ship follows and leaves", () => {
    const model = underWay();
    const flight = flightOf(model);
    const lamps = laneOf(flight, first);
    expect(model.objective).toBe("Help the two lost ships get home");
    expect(model.nextStep).toBe("Light the lamps");
    // A later lamp offers nothing before its turn.
    moveAda(model, lamps[1]!);
    expect(model.contextAction).not.toBe("light");
    moveAda(model, { x: lamps[0]!.x + TALK_RANGE + 5, y: lamps[0]!.y });
    expect(model.contextAction).not.toBe("light");
    moveAda(model, { x: lamps[0]!.x + TALK_RANGE - 5, y: lamps[0]!.y });
    flight.dangerFor = 1;
    expect(model.useView).toMatchObject({ glyph: "light", label: "Light", targetId: lamps[0]!.id });
    expect(placedDestination(flight, first)).toBeDefined();
    model.interact();
    expect(progressOf(model).andromeda!.lampsLit).toEqual({ [first]: 1 });
    expect(nextLamp(flight)?.id).toBe(lamps[1]!.id);
    expect(placedDestination(flight, first)).toBeUndefined();
    expect(lampLights(flight)).toHaveLength(1);
    const ship = followingLostShip(flight)!;
    expect(apart(flight, ship, progressOf(model).requiredSites![first]!)).toBe(0);
    for (let step = 0; step < 300; step++) {
      model.step(1 / 30, idle);
    }
    expect(apart(flight, ship, lamps[0]!.wait)).toBeLessThan(15);
    lightLane(model);
    expect(progressOf(model).andromeda).toMatchObject({
      lampsLit: { [first]: lamps.length },
      lostShipsHelped: 1,
    });
    expect(model.nextStep).toBe("Find the ships");
    // From the last lamp it flies home and out of view.
    Object.assign(ship, lamps.at(-1)!.wait, { velocity: { x: 0, y: 0 } });
    const seen: number[] = [];
    for (let step = 0; step < 300 && followingLostShip(flight); step++) {
      seen.push(apart(flight, ship, flight.player));
      model.step(1 / 30, idle);
    }
    expect(followingLostShip(flight)).toBeUndefined();
    expect(seen.at(-1)).toBeGreaterThan(300);
    expect(Math.max(...seen.slice(1).map((gap, index) => gap - seen[index]!))).toBeLessThan(200);
  });

  it("protects Ada in the light until she fires, but not in a boss fight", () => {
    const model = underWay();
    const flight = flightOf(model);
    endArrivalGrace(flight);
    besideNextLamp(model);
    expect(adaProtected(flight)).toBe(false);
    model.interact();
    expect(adaProtected(flight)).toBe(true);
    model.step(1 / 30, { ...idle, aim: { x: 1, y: 0 }, fire: true });
    expect(adaProtected(flight)).toBe(false);
    const held = flight.time;
    while (flight.time - held < ANDROMEDA_LAMPS.holdFireSeconds + 0.1) {
      model.step(1 / 30, idle);
    }
    expect(adaProtected(flight)).toBe(true);
    const drone = flight.objects.find(({ kind }) => kind === "enemy");
    const enemy = { engaged: true, fleeing: false, hp: 5, returning: false };
    flight.objects.push({
      ...drone,
      enemy,
      hp: 5,
      id: ANDROMEDA_REDACT.id,
      kind: "enemy",
      radius: 1,
      x: 0,
      y: 0,
    } as unknown as FlightState["objects"][number]);
    expect(adaProtected(flight)).toBe(false);
    flight.objects.pop();
    flight.player.x += ANDROMEDA_LAMPS.light;
    expect(adaProtected(flight)).toBe(false);
  });

  it("drives the middle lamp's drones out of the light and needs none destroyed", () => {
    const model = underWay();
    const flight = flightOf(model);
    const lamps = laneOf(flight, first);
    const middle = lamps[Math.floor(lamps.length / 2)]!;
    while (nextLamp(flight)!.index < middle.index) {
      const { x, y } = nextLamp(flight)!;
      moveAda(model, { x, y });
      model.interact();
    }
    moveAda(model, middle);
    const drones = () =>
      flight.objects.filter(({ enemy, hp }) => enemy?.packId === `lamps:${first}` && hp > 0);
    expect(drones().length).toBeGreaterThanOrEqual(5);
    expect(drones().length).toBeLessThanOrEqual(8);
    expect(drones().every(({ enemy }) => enemy!.archetype === "swarm")).toBe(true);
    model.interact();
    const { shield } = flight;
    const inside = () =>
      drones().filter((drone) => apart(flight, drone, middle) < ANDROMEDA_LAMPS.light - 2).length;
    for (let step = 0; step < 90; step++) {
      model.step(1 / 30, idle);
    }
    expect(inside()).toBe(0);
    for (let step = 0; step < 60; step++) {
      model.step(1 / 30, idle);
      expect(inside()).toBe(0);
    }
    expect(flight.shield).toBe(shield);
    lightLane(model);
    expect(progressOf(model).andromeda!.lostShipsHelped).toBe(1);
  });

  it("keeps lit lamps across a save and a new flight, and lit for good once home", () => {
    let model = underWay();
    const places = laneLamps(flightOf(model)).map(({ x, y }) => ({ x, y }));
    besideNextLamp(model);
    // The next lamp is the story's destination, in view and on the map, and its marker saves.
    const { id } = nextLamp(flightOf(model))!;
    model.markerTargetDisplayed(id);
    expect(model.targetMarkers(GAME_AREA).find((marker) => marker.id === id)).toMatchObject({
      identified: true,
      taskCategory: "story",
    });
    expect(model.map?.places.find((place) => place.id === id)).toMatchObject({
      kind: "destination",
      objective: true,
      symbol: "destination",
    });
    expect(model.map?.quests.find(({ kind }) => kind === "story")).toMatchObject({ target: id });
    model.interact();
    expect(model.map?.places.some((place) => place.id === id)).toBe(false);
    model = relaunch(CONTENT, model.save());
    const lit = () => laneLamps(flightOf(model)).filter((lamp) => lamp.lit).length;
    expect(lit()).toBe(1);
    // @ts-expect-error Private: the shield-failure jump.
    model.jumpHome();
    model.startGalaxy(5);
    expect(lit()).toBe(1);
    expect(laneLamps(flightOf(model)).map(({ x, y }) => ({ x, y }))).toEqual(places);
    expect(followingLostShip(flightOf(model))).toMatchObject(laneLamps(flightOf(model))[0]!.wait);
    expect(placedDestination(flightOf(model), first)).toBeUndefined();
    lightLane(model);
    model = relaunch(CONTENT, model.save());
    expect(lit()).toBe(laneOf(flightOf(model), first).length);
  });

  it("loads saves from before the lamps", () => {
    const model = searching();
    const flight = flightOf(model);
    const lamps = laneOf(flight, second).length;
    // The first ship was helped by its talk alone.
    progressOf(model).andromeda!.lostShipsHelped = 1;
    const loaded = relaunch(CONTENT, model.save());
    expect(progressOf(loaded).andromeda).toMatchObject({ lostShipsHelped: 1 });
    expect(laneLamps(flightOf(loaded)).map(({ ship }) => ship)).toEqual(
      Array.from({ length: lamps }, () => second),
    );
    expect(lampLights(flightOf(loaded))).toEqual([]);
    expect(nextLamp(flightOf(loaded))).toBeUndefined();
    const { andromeda } = progressOf(loaded);
    const valid = (lampsLit: unknown) => validAndromedaProgress({}, { ...andromeda, lampsLit });
    expect(valid({ [first]: 4, [second]: 0 })).toBe(true);
    for (const lampsLit of [
      { [second]: -1 },
      { [second]: 7 },
      { [second]: 0.5 },
      { other: 1 },
      1,
    ]) {
      expect(valid(lampsLit)).toBe(false);
    }
    expect(
      validAndromedaProgress({}, { ...andromeda, lampsLit: { [second]: 0 }, lostShipsHelped: 0 }),
    ).toBe(false);
    expect(restoreSave(loaded.save())).not.toBeNull();
  });

  it("points out each lamp once, and drops the line once it is lit", () => {
    const model = underWay();
    const flight = flightOf(model);
    model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock");
    delete flight.awaitsSteering;
    const lamps = laneOf(flight, first);
    const listen = () => {
      const heard: (string | undefined)[] = [];
      for (let step = 0; step < 20; step++) {
        flight.dangerFor = 0;
        model.step(0.1, idle);
        const text = model.conversation?.text;
        if (text !== heard.at(-1)) {
          heard.push(text);
        }
      }
      return heard;
    };
    const say = () => {
      const { x, y } = nextLamp(flight)!;
      moveAda(model, { x, y });
      model.dismissConversation();
      return listen();
    };
    expect(say()).toContain(LAMP_PROMPTS.first.text);
    model.interact();
    expect(model.conversation?.text).not.toBe(LAMP_PROMPTS.first.text);
    expect(listen()).toContain(LAMP_LIT_CUE.line.text);
    model.dismissConversation();
    while (nextLamp(flight)!.index < lamps.length - 1) {
      moveAda(model, nextLamp(flight)!);
      model.interact();
    }
    expect(say()).toContain(LAMP_PROMPTS.last.text);
  });

  it("takes under a minute to fly, with the ship close behind", () => {
    const model = underWay();
    const flight = flightOf(model);
    const world = flightWorldContext(flight);
    let seconds = 0;
    while (nextLamp(flight) && seconds < 70) {
      const way = worldDelta(world, flight.player, nextLamp(flight)!);
      const size = Math.hypot(way.x, way.y);
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      model.step(1 / 20, { ...idle, move: { x: way.x / size, y: way.y / size } });
      seconds += 1 / 20;
      if (model.contextAction === "light") {
        model.interact();
      }
    }
    expect(seconds).toBeLessThan(60);
  });
});

describe("Pip's way to the settlement", () => {
  const pipOf = (model: GameModel) => placedDestination(flightOf(model), ANDROMEDA_PLACES.pip)!;
  const settlementOf = (model: GameModel) => progressOf(model).andromeda!.settlement!;
  let settled: number | undefined;
  /** The last lamp lights beside the settlement that has the parts, with Pip's post there in view. */
  function atSettlement(): GameModel {
    for (let seed = settled ?? 1; seed <= 80; seed++) {
      const model = searching(seed);
      const flight = flightOf(model);
      const world = flightWorldContext(flight);
      const [home] = settlementsNear(world, ECONOMY, 1, laneHome(flight, second)!);
      if (!home) {
        continue;
      }
      const post = pipPartsPost(
        world,
        home,
        progressOf(model).requiredSites![ANDROMEDA_PLACES.beacon]!,
      );
      const towards = (from: Vec, by: number) => {
        const way = worldDelta(world, from, post);
        const size = Math.hypot(way.x, way.y);
        return { x: from.x + (way.x * by) / size, y: from.y + (way.y * by) / size };
      };
      const ada = towards(home, 100);
      const lighting = towards(laneOf(flight, second).at(-1)!, 140);
      if (![ada, lighting].every((from) => shipInView(from, 0, post))) {
        continue;
      }
      settled = seed;
      progressOf(model).andromeda!.settlement = home.id;
      progressOf(model).andromeda!.lostShipsHelped = 1;
      progressOf(model).captainReleased = true;
      model.step(0.001, idle);
      besideLostShip(model, second);
      model.interact();
      model.choose("continue");
      while (nextLamp(flight)!.index < laneOf(flight, second).length - 1) {
        besideNextLamp(model);
        model.interact();
      }
      moveAda(model, lighting);
      model.interact();
      expect(progressOf(model).andromeda!.lostShipsHelped).toBe(2);
      moveAda(model, ada);
      return model;
    }
    throw new Error("No seed's last lamp shows Pip's post at a settlement");
  }
  /** Steps until Use offers the settlement's talk, with Pip's greatest move in view. */
  function awaitTalk(model: GameModel): number {
    let most = 0;
    for (let step = 0; step < 450 && model.contextAction !== "talk"; step++) {
      flightOf(model).dangerFor = 0;
      const { x, y } = pipOf(model);
      const seen = shipInView(flightOf(model).player, 0, { x, y });
      model.step(1 / 30, idle);
      if (seen) {
        most = Math.max(most, apart(flightOf(model), { x, y }, pipOf(model)));
      }
    }
    return most;
  }

  it("brings him in from off screen, and the talk waits for him", () => {
    const model = atSettlement();
    const flight = flightOf(model);
    model.step(1 / 30, idle);
    expect(model.contextAction).not.toBe("talk");
    model.interact();
    expect(model.state.dialogue).toBeNull();
    expect(shipInView(flight.player, 0, pipOf(model))).toBe(false);
    expect(flyingPip(flight)).toBeDefined();
    expect(awaitTalk(model)).toBeLessThan(20);
    expect(model.contextAction).toBe("talk");
    expect(shipInView(flight.player, 0, pipOf(model))).toBe(true);
    for (let step = 0; step < 240; step++) {
      model.step(1 / 30, idle);
    }
    expect(flyingPip(flight)).toBeUndefined();
    model.interact();
    expect(model.state.dialogue?.context).toBe("andromeda:parts");
  });

  it("still comes after Continue on his way, and is there on a new flight", () => {
    const model = atSettlement();
    for (let step = 0; step < 20; step++) {
      model.step(1 / 30, idle);
    }
    const loaded = relaunch(CONTENT, model.save());
    expect(pipOf(loaded)).toMatchObject({ x: pipOf(model).x, y: pipOf(model).y });
    expect(loaded.contextAction).not.toBe("talk");
    expect(awaitTalk(loaded)).toBeLessThan(20);
    expect(loaded.contextAction).toBe("talk");
    // @ts-expect-error Private: the shield-failure jump.
    model.jumpHome();
    model.startGalaxy(5);
    const { x, y } = settlementsNear(
      flightWorldContext(flightOf(model)),
      ECONOMY,
      1e5,
      flightOf(model).player,
    ).find(({ id }) => id === settlementOf(model))!;
    moveAda(model, { x, y: y + 100 });
    model.step(0.001, idle);
    expect(model.contextAction).toBe("talk");
  });

  it("has him in view from anywhere within Talk range, clear of the settlement", () => {
    const model = atSettlement();
    awaitTalk(model);
    const flight = flightOf(model);
    const pip = pipOf(model);
    const [home] = settlementsNear(flightWorldContext(flight), ECONOMY, 200, pip);
    for (let turn = 0; turn < 16; turn++) {
      const angle = (turn * Math.PI) / 8;
      const ada = { x: home!.x + Math.cos(angle) * 150, y: home!.y + Math.sin(angle) * 150 };
      const at = worldDelta(flightWorldContext(flight), ada, pip);
      expect(Math.abs(at.x - at.y) + STORY_DRAWN_HALF).toBeLessThanOrEqual(360);
      expect(Math.abs(at.x + at.y) / 2 + STORY_DRAWN_HALF).toBeLessThanOrEqual(180);
    }
    // An outpost draws at most 80 px wide.
    const apart = worldDelta(flightWorldContext(flight), home!, pip);
    expect(Math.abs(apart.x - apart.y)).toBeGreaterThan(40 + STORY_DRAWN_HALF);
    // Beside Pip, Use opens the talk too.
    moveAda(model, { x: pip.x, y: pip.y });
    model.step(0.001, idle);
    model.interact();
    expect(model.state.dialogue?.context).toBe("andromeda:parts");
  });

  it("flies him off when Ada is still beside him", () => {
    const model = atSettlement();
    const { x, y } = pipOf(model);
    moveAda(model, { x, y: y + 150 });
    expect(awaitTalk(model)).toBeLessThan(20);
    expect(apart(flightOf(model), pipOf(model), { x, y })).toBeGreaterThan(300);
  });
});
