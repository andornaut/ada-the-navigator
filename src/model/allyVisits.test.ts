import { describe, expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { type ConversationLine, SPEAKERS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  ALLY_VISIT_COPY,
  ALLY_VISITS,
  allyVisitLines,
  friendSpeaker,
  PROJECT_FRIENDS,
  WHALE_VISIT_COPY,
} from "../data/projectAllies.ts";
import { galaxyProjects } from "../data/projects.ts";
import { WIDEST_VIEW } from "../data/screen.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { fromScreen, toScreen } from "../lib/index.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import { createEnemy } from "./ai/index.ts";
import { type AllyVisitHost, awaitAda, dropAllyVisit, stepAllyVisits } from "./allyVisits.ts";
import { ensureStation } from "./flight/index.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { activePhantomSong, allyWing, stepPhantomAllies } from "./phantom/allies/index.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";
import { onScreen } from "./viewport.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const VISIT = ALLY_VISITS.chance / 2;
const NO_VISIT = ALLY_VISITS.chance;

/** A calm flight in a galaxy whose projects are all funded, with nothing near Ada. */
function flying(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  model.startGalaxy(galaxy);
  Object.assign(model.state.progress[galaxy], {
    donated: Object.fromEntries(galaxyProjects(galaxy).map(({ cost, id }) => [id, cost])),
    holodisk: true,
    questComplete: true,
    resolved: true,
  });
  Object.assign(model.state, { dialogue: null });
  model.state.flight!.objects = [];
  return model;
}

/** An enemy of a pack, engaged with Ada 400 units off. */
function attacker(model: GameModel, id: string, packId: string | null, escortOf?: string) {
  const { galaxy, player } = model.state.flight!;
  const definition = enemyDefinition(galaxy, "fighter", id);
  const at = { x: player.x + 400, y: player.y };
  const enemy = createEnemy(
    definition,
    { archetype: "fighter", id, packId, phase: 0, ...(escortOf ? { escortOf } : {}) },
    at,
  );
  enemy.engaged = true;
  return { ...at, enemy, hp: definition.hp, id, kind: "enemy", radius: 10 } as SpaceObject;
}

/** The visits stepped alone, their lines each shown and over at once. */
function visits(galaxy: GalaxyNumber) {
  const model = flying(galaxy);
  const { state } = model;
  const flight = state.flight!;
  const said: string[] = [];
  let rolls: number[] = [];
  const host: AllyVisitHost = {
    draw: () => rolls.shift() ?? 0,
    radius: 21,
    speechFits: () => true,
    state,
    talk: {
      pending: () => false,
      poiArrival: (_id, lines, { onFirstShowing, ready }) => {
        if (ready?.() !== false) {
          said.push((lines as readonly ConversationLine[])[0]!.text);
          onFirstShowing?.();
        }
      },
    },
  };
  const met = galaxyProjects(galaxy).map(({ id }) => id);
  state.progress[galaxy].metAllies = [...met];
  return {
    flight,
    met,
    model,
    said,
    state,
    step: (dt = 0.1, ...draws: number[]) => {
      rolls = draws;
      stepAllyVisits(host, dt, flight);
      return rolls.length;
    },
  };
}

describe("a project ally's visits", () => {
  it("rolls once for each group and brings the ally Ada has not flown with for longest", () => {
    const { flight, met, model, state, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a"), attacker(model, "pack:a:1", "pack:a")];
    expect(step(0.1, NO_VISIT, 0)).toBe(1);
    expect(step(0.1, 0)).toBe(1);
    expect(flight.allyVisit).toBeUndefined();

    flight.objects.push(attacker(model, "guard:0", "guard:escorts", "guard"));
    step(0.1, VISIT);
    expect(flight.allyVisit).toMatchObject({ allies: [{ id: `project:1:${met[0]}` }] });
    expect(state.progress[1].metAllies).toEqual([met[1], met[2], met[0]]);
    // Another group that engages meanwhile brings no second ally, then or later.
    flight.objects.push(attacker(model, "pack:b:0", "pack:b"));
    expect(step(0.1, 0)).toBe(1);
    expect(flight.allyVisit!.allies).toHaveLength(1);
  });

  it("rolls again for an ambient pack that comes back after it is gone", () => {
    const { flight, model, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, NO_VISIT);
    flight.objects = [];
    step();
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    expect(step(0.1, NO_VISIT)).toBe(0);
  });

  it("stays while an enemy is engaged, says farewell, and starts the interval as it leaves", () => {
    const { flight, model, said, state, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT, 0, 0.99);
    step();
    step();
    expect(said).toEqual([ALLY_VISIT_COPY.arrival[0]!.line]);
    flight.objects = [];
    step();
    expect(said).toEqual([ALLY_VISIT_COPY.arrival[0]!.line, ALLY_VISIT_COPY.farewell[2]!.line]);
    expect(flight.allyVisit).toMatchObject({ allies: [], departures: [{}] });
    expect(state.allyVisitWait).toBe(ALLY_VISITS.intervalSeconds);

    // A group that engages before the interval has passed is not rolled.
    step(ALLY_VISITS.intervalSeconds - 1);
    flight.objects = [attacker(model, "pack:b:0", "pack:b")];
    expect(step(0.5, VISIT)).toBe(1);
    step(1);
    expect(state.allyVisitWait).toBeUndefined();
    flight.objects = [attacker(model, "pack:c:0", "pack:c")];
    step(0.1, VISIT);
    expect(flight.allyVisit?.allies).toHaveLength(1);
  });

  it("leaves without a word when a boss engages, and never joins a boss fight", () => {
    const { id } = SUNFLOWER_CAPITAL_BOSS;
    const { flight, model, said, state, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT);
    step();
    said.length = 0;
    const boss = attacker(model, id, null);
    flight.objects.push(boss);
    step();
    expect(flight.allyVisit).toMatchObject({ allies: [], departures: [{}] });
    expect(said).toEqual([]);

    delete flight.allyVisit;
    delete state.allyVisitWait;
    flight.objects = [boss, attacker(model, `${id}:0`, null, id)];
    expect(step(0.1, VISIT)).toBe(1);
    flight.objects.push(attacker(model, "pack:b:0", "pack:b"));
    expect(step(0.1, VISIT)).toBe(1);
  });

  it("brings the nursery whale to sing alone at the base reach, and she never fires", () => {
    const { flight, model, state, step } = visits(3);
    state.progress[3].metAllies = ["nurseryBeacon"];
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT);
    const { allies } = allyWing(flight)!;
    expect(activePhantomSong(allies)).toMatchObject({ radius: 300 });
    Object.assign(flight.objects[0]!, { x: allies[0]!.x + 50, y: allies[0]!.y });
    expect(stepPhantomAllies({ accelerationSeconds: 1, maxSpeed: 200 }, 1, flight, allies)).toEqual(
      [],
    );
  });

  it("keeps the ally beside Ada across the world's seam", () => {
    const { flight, model, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT);
    flight.objects = [];
    const [ally] = flight.allyVisit!.allies;
    const side = flight.topology!.side;
    flight.player.x -= side;
    stepPhantomAllies({ accelerationSeconds: 1, maxSpeed: 200 }, 0.01, flight, [ally!]);
    expect(Math.abs(ally!.x - flight.player.x)).toBeLessThan(500);
  });

  it("stays on screen beside Ada while it talks, however fast she flies", () => {
    const { flight, model, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT);
    flight.objects = [];
    const visit = flight.allyVisit!;
    expect(visit.close).toBe(true);
    const { maxSpeed } = CONTENT.tuning.physics;
    flight.velocity = { x: maxSpeed, y: 0 };
    for (let frame = 0; frame < 40 * 30; frame++) {
      flight.time += 1 / 30;
      flight.player.x += maxSpeed / 30;
      stepPhantomAllies({ accelerationSeconds: 0.36, maxSpeed }, 1 / 30, flight, visit.allies);
      if (frame > 5 * 30) {
        const { x, y } = visit.allies[0]!;
        expect(onScreen(WIDEST_VIEW, flight.player, { radius: -21, x, y })).toBe(true);
      }
    }
  });

  it("ends without a farewell with the flight, and its interval outlasts a galaxy reset", () => {
    const { flight, model, state, step } = visits(1);
    flight.objects = [attacker(model, "pack:a:0", "pack:a")];
    step(0.1, VISIT);
    const reset = resetGalaxy(model.saveDocument(), 7);
    expect(reset).toMatchObject({ allyVisitWait: ALLY_VISITS.intervalSeconds, flight: null });
    expect(reset.progress[1].metAllies).toBeUndefined();
    dropAllyVisit(state);
    expect(flight.allyVisit).toBeUndefined();
    expect(state.allyVisitWait).toBe(ALLY_VISITS.intervalSeconds);
  });
});

describe("a project ally's first meeting", () => {
  /** Docks at the nearest station, then undocks. */
  function undock(model: GameModel): string {
    const flight = model.state.flight!;
    const progress = model.state.progress[flight.galaxy];
    const [station] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      flight.galaxy,
      60_000,
      flight.player,
    );
    ensureStation(CONTENT, station!.id, flight);
    progress.stations = [station!.id];
    flight.player = { x: station!.x + 60, y: station!.y };
    flight.velocity = { x: 0, y: 0 };
    flight.dangerFor = 0;
    model.interact();
    expect(model.state.docked).toBe(station!.id);
    model.undock();
    return station!.id;
  }
  /** Steps in open space, skipping each line, until `done`; returns the lines' first texts. */
  function fly(model: GameModel, seconds: number, done: () => boolean, dt = 0.25): string[] {
    const heard: string[] = [];
    for (let time = 0; time < seconds && !done(); time += dt) {
      const flight = model.state.flight!;
      flight.objects = flight.objects.filter(({ kind }) => kind === "station");
      flight.shots = [];
      model.step(dt, idle);
      if (model.conversation) {
        heard.push(model.conversation.text);
        closeConversation(model);
      }
    }
    return heard;
  }

  it("meets one ally at each undocking, who waits, flies along and says farewell", () => {
    let model = flying(1);
    const [first, second] = galaxyProjects(1).map(({ id }) => id);
    const visit = () => model.state.flight!.allyVisit;
    undock(model);
    expect(visit()).toMatchObject({ project: first, waiting: true });
    const place = { ...visit()!.place! };
    const { player } = model.state.flight!;
    expect(onScreen(WIDEST_VIEW, player, { ...visit()!.allies[0]!, radius: 60 })).toBe(false);
    const meeting = PROJECT_FRIENDS[first!]!.meeting[0]!.text;
    expect(fly(model, 5, () => Boolean(model.state.progress[1].metAllies))).toEqual([meeting]);
    expect(visit()?.place).toEqual(place);
    fly(model, 1, () => false);
    expect(visit()!.waiting).toBeUndefined();

    // Continue keeps the ally and does not repeat the meeting.
    const saved = model.save();
    model = relaunch(CONTENT, saved);
    model.state.dialogue = null;
    expect(visit()?.meeting).toBeCloseTo(ALLY_VISITS.meetingSeconds - 1, 0);
    const heard = fly(model, ALLY_VISITS.meetingSeconds + 20, () => !visit()?.allies.length);
    expect(heard).not.toContain(meeting);
    expect(ALLY_VISIT_COPY.farewell.map(({ line }) => line)).toContain(heard.at(-1));
    expect(model.state.allyVisitWait).toBeGreaterThan(ALLY_VISITS.intervalSeconds - 1);
    fly(model, 5, () => !visit());

    undock(model);
    expect(visit()?.project).toBe(second);
    // Docking before the lines leaves the meeting for the next undocking. The ally, seen on its
    // way, turns back to her from where it was.
    const [ally] = visit()!.allies;
    Object.assign(ally!, { ...visit()!.place, velocity: { x: 0, y: 0 } });
    const seen = { x: ally!.x, y: ally!.y };
    undock(model);
    expect(visit()).toMatchObject({ allies: [seen], departures: [], project: second });
  });

  it.each([
    { side: 1, x: -60 },
    { side: -1, x: 60 },
  ])(
    "waits below Ada on side $side, away from a station at $x and clear of a rock",
    ({ side, x }) => {
      const model = flying(1);
      const id = undock(model);
      const flight = model.state.flight!;
      const station = flight.objects.find((object) => object.id === id)!;
      const offset = fromScreen({ x, y: 0 });
      flight.player = { x: station.x - offset.x, y: station.y - offset.y };
      const wait = () => {
        delete flight.allyVisit;
        awaitAda({ draw: () => 0, radius: 21, state: model.state }, id, flight);
        const ally = flight.allyVisit!.place!;
        const { player } = flight;
        return { ally, screen: toScreen({ x: ally.x - player.x, y: ally.y - player.y }) };
      };
      flight.objects = [station];
      const open = wait();
      expect(open.screen.x * side).toBeCloseTo(ALLY_VISITS.waitAcross + 21);
      expect(open.screen.y).toBeCloseTo(ALLY_VISITS.waitBelow);

      const rock = { ...station, id: "rock", kind: "rock" as const, radius: 10 };
      flight.objects.push({ ...rock, x: open.ally.x, y: open.ally.y });
      const moved = wait();
      expect(moved.screen.x * side).toBeGreaterThan(open.screen.x * side);
      expect(moved.screen.y).toBeCloseTo(ALLY_VISITS.waitBelow);
      expect(Math.hypot(moved.ally.x - open.ally.x, moved.ally.y - open.ally.y)).toBeGreaterThan(
        31,
      );
    },
  );

  it("refuses a save whose visit or met allies are not the galaxy's own", () => {
    const model = flying(1);
    undock(model);
    const saved = model.save();
    expect(restoreSave(JSON.parse(saved))).not.toBeNull();
    for (const spoil of [
      (save: ReturnType<typeof JSON.parse>) => (save.flight.allyVisit.project = "loomHall"),
      (save: ReturnType<typeof JSON.parse>) => (save.flight.allyVisit.farewell = 1),
      (save: ReturnType<typeof JSON.parse>) => (save.progress[1].metAllies = ["loomHall"]),
      (save: ReturnType<typeof JSON.parse>) => (save.allyVisitWait = -1),
    ]) {
      const save = JSON.parse(saved);
      spoil(save);
      expect(restoreSave(save)).toBeNull();
    }
  });
});

it("says Gameplay's names and lines", () => {
  const copy = gameplayDoc("player-copy.md");
  const role: Record<string, string> = { whaleFamily: "Whale family" };
  for (const project of GALAXY_NUMBERS.flatMap(galaxyProjects)) {
    const { meeting, name, promise, thanks } = PROJECT_FRIENDS[project.id]!;
    const speaker = role[friendSpeaker(project.id)] ?? friendSpeaker(project.id);
    expect(copy.replaceAll(/ +/gu, " ").toLowerCase()).toContain(
      `| ${project.name} | ${speaker} | "${promise}" | "${thanks}" |`.toLowerCase(),
    );
    expect(copy).toMatch(new RegExp(`\\| ${project.name} +\\| ${name} +\\|`, "iu"));
    const start = copy.indexOf(`\n${project.name}:\n`);
    const lines = meeting.map(({ mood, speaker, text }) => {
      const label = role[speaker] ?? speaker[0]!.toUpperCase() + speaker.slice(1);
      return `- ${label}: "${text}"${mood ? ` (${mood})` : ""}`;
    });
    expect(copy.slice(start).startsWith(`\n${project.name}:\n\n${lines.join("\n")}\n`)).toBe(true);
    const [visit] = allyVisitLines(0, "arrival", project.id);
    expect(SPEAKERS[visit!.speaker]).toBeDefined();
    expect(meeting.some(({ speaker }) => speaker === visit!.speaker)).toBe(true);
  }
  for (const pool of [ALLY_VISIT_COPY, WHALE_VISIT_COPY]) {
    for (const { answer, line } of [...pool.arrival, ...pool.farewell]) {
      expect(copy.replaceAll(/ +/gu, " ")).toContain(`| "${line}" | "${answer}" (happy) |`);
    }
  }
});
