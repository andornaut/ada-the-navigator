import { describe, expect, it } from "vitest";

import { WHIRLPOOL_BOSS_CUES, WHIRLPOOL_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { asLaterFlight, endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch } from "../testing/launch.ts";
import { capitalBossActor, type RequiredCapitalBossProgress } from "./capitalBossEncounter.ts";
import { hit } from "./flight/hitResolution.ts";
import { clearWhirlpoolDiskSite, syncFlightRegion, whirlpoolSounderActor } from "./flight/index.ts";
import { projectBossCue } from "./game/bossCues.ts";
import { GameModel } from "./game/gameModel.ts";
import { liveEnemy } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { requiredRolePlanConsistent } from "./requiredRolePlans.ts";
import type { FlightState } from "./types.ts";
import { onScreen } from "./viewport.ts";

const SWEEP_SEEDS = 3;
const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const { approach, id: MANTA } = WHIRLPOOL_CAPITAL_BOSS;

const progressOf = (model: GameModel) => model.state.progress[3];
const flightOf = (model: GameModel) => model.state.flight!;
const siteOf = (model: GameModel) => progressOf(model).requiredSites!.holodisk!;
const mantaOf = (model: GameModel) => capitalBossActor(flightOf(model), MANTA);
const crewOf = (model: GameModel) =>
  stationPopulationObjects(flightOf(model)).filter(whirlpoolSounderActor);

/** A flight after the whale family's lead, its disk site saved at `site` when given. */
function launched(seed: number, site?: Vec): GameModel {
  let next = seed;
  const model = new GameModel(CONTENT, () => next++, SAVE_RESTORE);
  model.state.unlocked = [1, 3];
  model.state.prologueSeen = true;
  model.state.progress[1].holodisk = true;
  const progress = progressOf(model);
  progress.opened = true;
  model.startGalaxy(3);
  model.returnHome();
  Object.assign(progress, {
    introduced: true,
    known: ["whale", "family"],
    questComplete: true,
    resolved: true,
    sounder: { phase: "revealed" },
    stage: 5,
  });
  if (site) {
    progress.requiredSites!.holodisk = { ...site };
  }
  model.startGalaxy(3);
  asLaterFlight(flightOf(model));
  return model;
}

/** Whether the waypoint has exactly one of a living Manta Dreadnought and the disk. */
function held(model: GameModel): "manta" | "disk" | "both or neither" {
  const boss = mantaOf(model);
  const disk = flightOf(model).objects.some(({ id }) => id === "holodisk");
  const phase = progressOf(model).sounder?.phase;
  if (phase === "active" && boss && liveEnemy(boss) && !disk) {
    return "manta";
  }
  return phase === "resolved" && !boss && (disk || progressOf(model).holodisk)
    ? "disk"
    : "both or neither";
}

function flyTo(model: GameModel, { x, y }: Vec): void {
  const flight = flightOf(model);
  flight.player = { x, y };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
}

/** The state a failed placement leaves: the waypoint shows `phase` with nothing at `site`. */
function emptied(model: GameModel, sounder: RequiredCapitalBossProgress, site: Vec): void {
  clearWhirlpoolDiskSite(CONTENT, progressOf(model), flightOf(model));
  progressOf(model).sounder = sounder;
  progressOf(model).requiredSites!.holodisk = { ...site };
}

const inView = (model: GameModel) =>
  crewOf(model).some((ship) => onScreen(WIDEST_VIEW, flightOf(model).player, ship));

/** Ada in a flight that travelled to `arrival`, with the site `offset` from it. */
function besideArrival(seed: number, offset: number) {
  const model = launched(seed);
  const flight: FlightState = flightOf(model);
  const arrival = { x: 9000, y: -7000 };
  flight.arrivals = [arrival];
  const site = { x: arrival.x + offset, y: arrival.y };
  flyTo(model, arrival);
  emptied(model, { phase: "revealed" }, site);
  model.step(0.01, IDLE);
  return { arrival, model, site };
}

describe("the disk's site while its waypoint shows", () => {
  it.each([100, 400, 700, 1500])(
    "holds Manta when the saved site is %i from the flight start",
    (distance) => {
      const model = launched(977, { x: distance, y: 0 });
      expect(held(model)).toBe("manta");
      const site = siteOf(model);
      const moved = Math.hypot(site.x - distance, site.y);
      expect(moved > 0).toBe(distance < approach + 50);
      expect(model.map?.places.find(({ id }) => id === "holodisk")).toMatchObject(site);
      expect(held(relaunch(CONTENT, model.save()))).toBe("manta");
    },
  );

  it.each([
    ["revealed", { phase: "revealed" }],
    ["active", { phase: "active" }],
    ["away", { actors: [], phase: "away" }],
    ["resolved", { outcome: "defeated", phase: "resolved" }],
  ] as const)("fills an empty %s site in the running flight, outside Ada's view", (_, sounder) => {
    const model = launched(977);
    const site = { ...siteOf(model) };
    flyTo(model, site);
    emptied(model, sounder, site);
    if (sounder.phase === "resolved") {
      flyTo(model, { x: site.x + 600, y: site.y });
    }
    model.step(0.01, IDLE);
    expect(held(model)).toBe(sounder.phase === "resolved" ? "disk" : "manta");
    expect(inView(model)).toBe(false);
  });

  it.each(["revealed", "active"] as const)("repairs an empty %s site on Continue", (phase) => {
    const model = launched(977);
    const site = { ...siteOf(model) };
    flyTo(model, site);
    emptied(model, { phase }, site);
    const resumed = relaunch(CONTENT, model.save());
    expect(flightOf(resumed).seed).toBe(flightOf(model).seed);
    expect(held(resumed)).toBe("manta");
    expect(inView(resumed)).toBe(false);
  });

  it("replaces a boss lost without a casualty event, with its leftover crew", () => {
    const model = launched(977);
    flyTo(model, siteOf(model));
    const flight = flightOf(model);
    flight.objects = flight.objects.filter(({ id }) => id !== MANTA);
    flight.world.notables[MANTA] = null;
    model.step(0.01, IDLE);
    expect(held(model)).toBe("manta");
    expect(new Set(crewOf(model).map(({ id }) => id)).size).toBe(crewOf(model).length);
    expect(held(relaunch(CONTENT, model.save()))).toBe("manta");
  });

  it("never stands empty across seeds, phases and old saved sites", () => {
    for (let seed = 1; seed <= SWEEP_SEEDS; seed++) {
      for (const distance of [100, 700, 1500]) {
        const angle = seed * 2.4;
        const near = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
        const model = launched(seed * 977, near);
        expect(held(model), `launch ${seed} ${distance}`).toBe("manta");
        for (const phase of ["revealed", "active"] as const) {
          flyTo(model, near);
          emptied(model, { phase }, near);
          model.step(0.01, IDLE);
          expect(held(model), `${phase} ${seed} ${distance}`).not.toBe("both or neither");
          expect(inView(model), `${phase} ${seed} ${distance}`).toBe(false);
        }
      }
    }
  });
});

describe("a site inside an arrival's calm", () => {
  it.each([400, 900, 1500])("keeps the crew idle %i away until Ada comes to it", (offset) => {
    const { arrival, model, site } = besideArrival(977, offset);
    expect(held(model)).toBe("manta");
    expect(siteOf(model)).toEqual(site);
    expect(inView(model)).toBe(false);
    const flight = flightOf(model);
    endArrivalGrace(flight);
    const engaged = () => crewOf(model).some(({ enemy }) => enemy!.engaged);
    for (let step = 0; step < 60; step++) {
      flight.player = { ...arrival };
      model.step(0.05, IDLE);
      expect(engaged()).toBe(false);
      expect(flight.shots.some(({ enemy }) => enemy)).toBe(false);
    }
    for (let step = 0; step < 200 && !engaged(); step++) {
      flight.shield = model.shieldMax;
      flight.player = { ...site };
      model.step(0.05, IDLE);
    }
    expect(engaged()).toBe(true);
  });

  it("wakes the crew when Ada hits one of its ships", () => {
    const { model } = besideArrival(977, 900);
    const flight = flightOf(model);
    endArrivalGrace(flight);
    const boss = mantaOf(model)!;
    flyTo(model, { x: boss.x + 500, y: boss.y });
    model.step(0.05, IDLE);
    expect(boss.enemy!.engaged).toBe(false);
    hit(CONTENT, 1, null, boss, flight, []);
    for (let step = 0; step < 20 && !boss.enemy!.engaged; step++) {
      model.step(0.05, IDLE);
    }
    expect(boss.enemy!.engaged).toBe(true);
  });
});

it("finishes the quest from a repaired save: Manta falls, then Ada collects the disk", () => {
  const model = launched(977);
  emptied(model, { phase: "revealed" }, { x: 100, y: 0 });
  const resumed = relaunch(CONTENT, model.save());
  expect(siteOf(resumed)).not.toEqual({ x: 100, y: 0 });
  const flight = flightOf(resumed);
  endArrivalGrace(flight);
  const boss = mantaOf(resumed)!;
  flyTo(resumed, { x: boss.x + 300, y: boss.y });
  flight.shots.push({
    damage: 1000,
    enemy: false,
    hitIds: [],
    id: "hull-shot",
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
    x: boss.x,
    y: boss.y,
  });
  resumed.step(0.01, IDLE);
  expect(resumed.flightEvents).toContainEqual({ id: MANTA, type: "enemyDestroyed" });
  expect(progressOf(resumed).sounder).toEqual({ outcome: "defeated", phase: "resolved" });
  expect(held(resumed)).toBe("disk");
  flyTo(resumed, siteOf(resumed));
  resumed.step(0.01, IDLE);
  expect(progressOf(resumed).holodisk).toBe(true);
  expect(resumed.state.unlocked).toContain(4);
});

it("releases the disk with no boss, cue or reward when nothing fits", () => {
  const model = launched(977);
  const site = { ...siteOf(model) };
  emptied(model, { outcome: "released", phase: "resolved" }, site);
  const { stardust } = model.state.economy;
  model.step(0.01, IDLE);
  expect(held(model)).toBe("disk");
  expect(projectBossCue(progressOf(model), 3)).toBeUndefined();
  const resumed = relaunch(CONTENT, model.save());
  expect(held(resumed)).toBe("disk");
  flyTo(resumed, site);
  resumed.step(0.01, IDLE);
  expect(progressOf(resumed).holodisk).toBe(true);
  expect(resumed.state.economy.stardust).toBe(stardust);
  expect(resumed.conversation?.text).not.toBe(WHIRLPOOL_BOSS_CUES.resolved.text);
});

it("accepts a formation without its swarm or alone, but not with one escort", () => {
  const model = launched(977);
  const [boss, first, second, ...swarm] = crewOf(model);
  const site = {
    ...siteOf(model),
    hp: 1,
    id: "holodisk",
    kind: "destination" as const,
    radius: 30,
  };
  const consistent = (actors: ReturnType<typeof crewOf>) =>
    requiredRolePlanConsistent(3, { actors, role: "whirlpool-sounder", site });
  expect(consistent([boss!])).toBe(true);
  expect(consistent([boss!, first!, second!])).toBe(true);
  expect(consistent([boss!, first!, second!, swarm[1]!])).toBe(true);
  expect(consistent([boss!, first!])).toBe(false);
  expect(consistent([boss!, swarm[0]!])).toBe(false);
});
