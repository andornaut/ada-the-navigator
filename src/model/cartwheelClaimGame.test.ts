import { expect, it } from "vitest";

import { BOSS_ESCORTS } from "../data/bossEscorts.ts";
import {
  CARTWHEEL_CLAIM,
  CARTWHEEL_CLAIM_CUES,
  CARTWHEEL_FIELD_LABELS,
  CLAIM_ALLY_COPY,
} from "../data/capitalBosses.ts";
import { CONTENT as GAME_CONTENT } from "../data/content.ts";
import {
  type ConversationLine,
  CONVERSATIONS,
  MINER_CARRIER_LINES,
  SPEAKERS,
} from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { heavyLoadout } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { poiDiscoveryPool } from "../data/poiDiscoveryLore.ts";
import { radarRanges } from "../data/ranges.ts";
import { storyCallCopy } from "../data/storyCalls.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { GameContent, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import {
  beatCarrierFixture,
  completeCartwheelHubIntroductionFixture,
  declineFriendStory,
  flyCartwheelApproachFixture,
  giveHubOreFixture,
  shootHull,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { friendlyTrace } from "../testing/friendlyTrace.fixture.ts";
import { readStory, relaunch } from "../testing/launch.ts";
import { gameplayDoc, markdownSection } from "../testing/markdownTable.ts";
import { awaitStoryCall } from "../testing/storyCalls.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { pennyInstance, pennyPoints } from "./conversations/flight/index.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureStation, openCartwheelClaimField } from "./flight/index.ts";
import type { FlyingShip } from "./friendlyFlight.ts";
import { GameModel } from "./game/gameModel.ts";
import { liveEnemy, worldRecordObjectRemoval, worldSyncFlightRegion } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { flightLandmarkSites } from "./landmarks.ts";
import { ORE_FIELD_ROLE, worldOreFieldsNear } from "./oreFields.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

// These fixtures place no discovery caches, so a cache's own Penny line never takes a turn under
// test.
const CONTENT: GameContent = {
  ...GAME_CONTENT,
  tuning: {
    ...GAME_CONTENT.tuning,
    flight: {
      ...GAME_CONTENT.tuning.flight,
      spawnWeights: { ...GAME_CONTENT.tuning.flight.spawnWeights, pickup: 0 },
    },
  },
};

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const { id } = CARTWHEEL_CLAIM;

function flyTo(model: GameModel, { x, y }: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x, y };
  flight.velocity = { x: 0, y: 0 };
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
}

function beginClaim(content = CONTENT): GameModel {
  const seeds = [173, 301];
  const model = new GameModel(content, () => seeds.shift() ?? 503, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 3, 4, 5, 2];
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  const hub = visitCartwheelHubFixture(content, model);
  const flight = model.state.flight!;
  const progress = model.state.progress[2];
  completeCartwheelHubIntroductionFixture(model);
  expect(progress.stage).toBe(1);
  expect(progress.claim).toBeUndefined();
  const [first, second] = content.tuning.miningMilestones;
  flight.cargo = first;
  giveHubOreFixture(model);
  model.undock();
  expect(progress.stage).toBe(2);
  expect(progress.claim).toBeUndefined();
  const blocked = flight.storyScene!;
  flight.time = blocked.at + CARTWHEEL_STORY_SHIPS.scenes.blocked.duration;
  finishBlockedReaction(model);

  flyTo(model, hub);
  flight.cargo = second - first - 1;
  giveHubOreFixture(model);
  model.undock();
  expect(progress).toMatchObject({ deposited: second - 1, stage: 2 });
  expect(flight.objects.some(({ id }) => id === "miner")).toBe(false);
  flight.cargo = 1;
  giveHubOreFixture(model);
  model.undock();
  expect(progress.deposited).toBe(second);
  expect(progress.claim).toBeUndefined();
  expect(model.map?.places.some((place) => place.id === id)).toBe(false);

  const miner = flight.objects.find((object) => object.id === "miner")!;
  flyTo(model, miner);
  model.step(0.001, idle);
  model.interact();
  expect(model.state.dialogue?.context).toBe("miner");
  expect(progress.stage).toBe(3);
  expect(progress.claim?.phase).toBe("active");
  const uncharted = { ...progress };
  delete uncharted.claim;
  const talk = (at: typeof uncharted) =>
    interactionCopy({ galaxy: 2, progress: at }, model.state.dialogue!).lines;
  expect(talk(progress)).toEqual([...talk(uncharted), ...MINER_CARRIER_LINES]);
  model.choose("continue");
  expect(model.map?.places.find((place) => place.id === id)).toMatchObject({
    ...progress.claim!.site,
    label: "Outrigger Carrier",
    objective: true,
    travel: false,
  });
  return model;
}

function fieldRocks(flight: FlightState, fieldId: string): SpaceObject[] {
  return flight.objects.filter(
    (object) => object.role === ORE_FIELD_ROLE && object.id.startsWith(`${fieldId}:`),
  );
}

function hearCue(model: GameModel, cue: ConversationLine): void {
  for (let beat = 0; beat < 8 && model.conversation?.text !== cue.text; beat++) {
    closeConversation(model);
    model.step(0.001, idle);
  }
  expect(model.conversation).toMatchObject(cue);
}

it("keeps both Mine Layers intact and firing after a real hull hit", () => {
  const model = beginClaim();
  const flight = model.state.flight!;
  const actor = capitalBossActor(flight, id)!;
  flyTo(model, { x: actor.x + 300, y: actor.y });
  endArrivalGrace(flight);
  model.step(0.01, idle);
  hearCue(model, CARTWHEEL_CLAIM_CUES.approach);
  const mineLayers = [...heavyLoadout("capital", ROUTE_POSITION[2], id)!].flatMap(
    ([mount, weapon]) => (weapon === "mineLayer" ? [mount] : []),
  );
  const hp = actor.hp;
  const mountHp = actor.enemy!.hardpoints.map(({ hp }) => hp);
  const oldMine = {
    age: 1,
    damage: 3,
    id: "already-laid",
    ownerId: id,
    x: actor.x,
    y: actor.y + 200,
  };
  flight.mines = [oldMine];

  shootHull(flight, actor, 1);
  model.step(0.000001, idle);
  expect(actor.hp).toBe(hp - 1);
  expect(actor.enemy!.hardpoints.map(({ hp }) => hp)).toEqual(mountHp);
  expect(model.state.progress[2].claim?.phase).toBe("active");
  expect(flight.mines.find(({ id }) => id === oldMine.id)).toMatchObject({
    damage: oldMine.damage,
    ownerId: id,
    x: oldMine.x,
    y: oldMine.y,
  });
  expect(flight.mines.find(({ id }) => id === oldMine.id)?.end).toBeUndefined();

  const existing = new Set(flight.mines.map(({ id }) => id));
  for (const part of actor.enemy!.hardpoints) {
    part.cooldown = mineLayers.includes(part.id) ? 0 : 10;
  }
  model.step(0.01, idle);
  for (const id of mineLayers) {
    expect(actor.enemy!.hardpoints.find((part) => part.id === id)?.cooldown).toBeGreaterThan(1);
  }
  expect(flight.mines.filter(({ id }) => !existing.has(id))).toHaveLength(mineLayers.length);
  expect(mineLayers.length).toBeGreaterThan(0);
});

it("keeps the boss's escorts and its released wave through a reload and a return home", () => {
  let model = beginClaim();
  const escorts = () =>
    stationPopulationObjects(model.state.flight!).filter(
      (ship) => ship.enemy?.escortOf === id && liveEnemy(ship),
    );
  const kinds = () => escorts().map((ship) => [ship.id, ship.enemy!.archetype]);
  const { initial, waves } = BOSS_ESCORTS.get(id)!;
  expect(escorts()).toHaveLength(initial);
  const flight = model.state.flight!;
  const actor = capitalBossActor(flight, id)!;
  flyTo(model, { x: actor.x + 300, y: actor.y });
  endArrivalGrace(flight);
  model.step(0.01, idle);
  actor.hp = actor.enemy!.hp = actor.hp * 0.6;
  model.step(0.01, idle);
  model.step(0.01, idle);
  expect(escorts()).toHaveLength(initial + waves[0]!.ships);
  const lost = escorts()[0]!;
  worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, lost, flight);
  flight.objects = flight.objects.filter((object) => object !== lost);

  const saved = kinds();
  model = relaunch(CONTENT, model.save());
  expect(kinds()).toEqual(saved);

  model.state.flight!.dangerFor = 0;
  model.returnHome();
  model = new GameModel(CONTENT, () => 503, SAVE_RESTORE, model.save());
  expect(model.state.progress[2].claim?.phase).toBe("away");
  model.startGalaxy(2);
  expect(new Map(kinds() as [string, string][])).toEqual(new Map(saved as [string, string][]));
  expect(capitalBossActor(model.state.flight!, id)?.enemy?.wavesReleased).toBe(1);
  expect(restoreSave(model.save())).not.toBeNull();
});

const allyIds = (model: GameModel) =>
  model.state.flight!.claimAllies?.allies.map(({ id }) => id) ?? [];
const allyCopy: readonly ConversationLine[] = Object.values(CLAIM_ALLY_COPY).flat();

/** The allies' conversations, by their first lines, that show in the next steps, each skipped. */
function hearAllies(model: GameModel): string[] {
  const heard: string[] = [];
  for (let beat = 0; beat < 12; beat++) {
    const text = model.conversation?.text;
    if (allyCopy.some((line) => line.text === text)) {
      heard.push(text!);
    }
    closeConversation(model);
    model.step(0.001, idle);
  }
  return heard;
}

it.each([true, false])(
  "flies Ada's friends in the fight until the farewell (Pip met: %s)",
  (met) => {
    let model = beginClaim();
    model.state.progress[5].stage = met ? 3 : 2;
    const friends = met ? ["mica", "pip"] : ["mica"];
    let flight = model.state.flight!;
    let carrier = capitalBossActor(flight, id)!;
    model.step(0.01, idle);
    expect(allyIds(model)).toEqual([]);
    flyTo(model, { x: carrier.x + 300, y: carrier.y });
    endArrivalGrace(flight);
    model.step(0.01, idle);
    expect(allyIds(model)).toEqual(friends);
    hearCue(model, CARTWHEEL_CLAIM_CUES.approach);
    expect(hearAllies(model)).toEqual([CLAIM_ALLY_COPY.arrival[0].text]);

    // The carrier turns home: they leave without a word, and come back when it fights again.
    carrier.enemy!.returning = true;
    model.step(0.001, idle);
    expect(allyIds(model)).toEqual([]);
    expect(flight.claimAllies?.departures).toHaveLength(friends.length);
    expect(restoreSave(model.save())?.flight?.claimAllies).toEqual(flight.claimAllies);
    flight.claimAllies!.departures = [];
    Object.assign(carrier.enemy!, { engaged: true, returning: false });
    model.step(0.001, idle);
    expect(allyIds(model)).toEqual(friends);
    expect(hearAllies(model)).toEqual([]);

    const saved = model.save();
    model = relaunch(CONTENT, saved);
    flight = model.state.flight!;
    expect(allyIds(model)).toEqual(friends);
    const malformed = JSON.parse(saved);
    malformed.flight.claimAllies.allies[0].radius = -1;
    expect(restoreSave(malformed)).toBeNull();
    const older = JSON.parse(saved);
    delete older.flight.storyCraft;
    expect(restoreSave(older)?.flight?.claimAllies?.allies).toHaveLength(friends.length);
    older.flight.storyCraft = { miner: { x: 1, y: 1 } };
    expect(restoreSave(older)).toBeNull();
    expect(model.state.achievements.allies).toEqual([]);

    carrier = capitalBossActor(flight, id)!;
    const escort = flight.objects.find(({ enemy }) => enemy?.escortOf === id)!;
    flight.objects = flight.objects.filter(({ enemy, id: other }) => !enemy || other === id);
    shootHull(flight, carrier, 1000);
    model.step(0.000001, idle);
    expect(model.state.progress[2].claim?.phase).toBe("resolved");
    // The farewell waits for the last of the fight.
    flight.objects.push(escort);
    Object.assign(escort, { x: flight.player.x + 200, y: flight.player.y });
    Object.assign(escort.enemy!, { engaged: true, returning: false });
    flight.dangerFor = 1;
    expect(hearAllies(model)).toEqual([]);
    expect(allyIds(model)).toEqual(friends);
    flight.objects = flight.objects.filter((object) => object !== escort);
    flight.shots = [];
    // Without Pip, neither Pip's lines nor Ada's answer to Pip remain.
    const call = met ? "call:claimFarewell:pip" : "call:claimFarewell";
    const { lines } = storyCallCopy(call);
    expect(lines).toHaveLength(met ? 6 : 3);
    expect(flight.claimAllies?.close).toBe(true);
    expect(lines.some(({ speaker, text }) => speaker === "Pip" || text.includes("Pip"))).toBe(met);
    expect(awaitStoryCall(model)).toBe(call);
    model.turnCallPage(1);
    model = relaunch(CONTENT, model.save());
    flight = model.state.flight!;
    expect(model.state.dialogue).toMatchObject({ context: call, page: 1 });
    expect(allyIds(model)).toEqual(friends);
    // The farewell is lost with the flight its speakers were on.
    const left = relaunch(CONTENT, model.save());
    left.state.dialogue = null;
    left.returnHome();
    readStory(left);
    left.startGalaxy(2);
    left.state.dialogue = null;
    expect(awaitStoryCall(left)).toBeNull();
    model.converse("continue");
    model.step(0.001, idle);
    expect(allyIds(model)).toEqual([]);
    for (let beat = 0; beat < 40 && flight.claimAllies; beat++) {
      model.step(0.1, idle);
    }
    expect(flight.claimAllies).toBeUndefined();
  },
);

it("flies the allies in, out and in again without a jump on screen", () => {
  const model = beginClaim();
  model.state.progress[5].stage = 3;
  const flight = model.state.flight!;
  const carrier = capitalBossActor(flight, id)!;
  flyTo(model, { x: carrier.x + 300, y: carrier.y });
  endArrivalGrace(flight);
  const trace = friendlyTrace(flightWorldContext(flight));
  trace.note(1 / 60, flight.player, new Map());
  const fired = new Set<string>();
  const joins: number[] = [];
  let flying = 0;
  for (let frame = 0; frame < 11 * 60; frame++) {
    // Ada circles in the fight. The carrier gives up for a moment, then for three seconds.
    const angle = frame / 100;
    flight.shield = 10;
    if (frame === 3.5 * 60 || frame === 5.5 * 60) {
      carrier.enemy!.returning = true;
    } else if (frame === 3.5 * 60 + 20 || frame === 8.5 * 60) {
      Object.assign(carrier.enemy!, { engaged: true, returning: false });
    }
    model.step(1 / 60, { ...idle, move: { x: Math.cos(angle), y: Math.sin(angle) } });
    closeConversation(model);
    const { allies = [], departures = [] } = flight.claimAllies ?? {};
    if (allies.length > flying) {
      joins.push(frame);
    }
    flying = allies.length;
    const ships = [...allies, ...departures].map((ship) => [ship.id, ship as FlyingShip] as const);
    trace.note(1 / 60, flight.player, new Map(ships));
    for (const shot of flight.shots) {
      if (!shot.enemy && frame < 3.5 * 60) {
        fired.add(shot.id);
      }
    }
  }
  expect(joins.length).toBeGreaterThanOrEqual(3);
  expect(trace.faults).toEqual([]);
  expect(trace.peaks.acceleration).toBeLessThanOrEqual(850);
  expect(trace.peaks.turn).toBeLessThanOrEqual(3.5 + 1e-6);
  expect(fired.size).toBeGreaterThan(5);
}, 60_000);

it("says Gameplay's lines for the allies and for the talk that charts the carrier", () => {
  const flat = (text: string) => text.replace(/\s+/gu, " ");
  const copy = gameplayDoc("player-copy.md");
  const boss = flat(markdownSection(copy, "### Captain Claim and Outrigger Carrier"));
  for (const { speaker, text } of allyCopy) {
    const { name } = speaker === "miner" ? { name: "Mica" } : SPEAKERS[speaker];
    expect(boss.replace("Pip, if with them", "Pip")).toContain(`${name}: "${text}"`);
  }
  const talk = flat(markdownSection(copy, "### 2.miner: PARTY Mica"));
  for (const { speaker, text } of MINER_CARRIER_LINES) {
    expect(talk).toContain(`${speaker}: "${text}"`);
  }
});

it.each(["defeated", "salvaged"] as const)(
  "opens the same canonical Cartwheel field once when Claim is %s and preserves ordinary mining",
  (outcome) => {
    let model = beginClaim();
    const claim = model.state.progress[2].claim!;
    const field = worldOreFieldsNear(
      flightWorldContext(model.state.flight!),
      2,
      1,
      claim.fieldSite,
    )[0]!;
    expect(field).toMatchObject({ ...claim.fieldSite, id: claim.fieldId });
    const active = capitalBossActor(model.state.flight!, id)!;
    expect(active.routeId).toBeUndefined();
    flyTo(model, field);
    model.step(0.01, idle);
    expect(fieldRocks(model.state.flight!, field.id)).toEqual([]);
    expect(restoreSave(model.save())?.progress[2].claim).toEqual(claim);
    model = relaunch(CONTENT, model.save());
    expect(capitalBossActor(model.state.flight!, id)).toEqual(active);

    const beforeReturn = capitalBossActor(model.state.flight!, id);
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    expect(model.state.progress[2].claim?.phase).toBe("away");
    model = new GameModel(CONTENT, () => 503, SAVE_RESTORE, model.save());
    model.startGalaxy(2);
    expect(model.state.progress[2].claim).toEqual(claim);
    // Ada left mid-fight, so Claim waits settled, with its hull and mounts as they were.
    const waiting = capitalBossActor(model.state.flight!, id)!;
    expect(waiting).toMatchObject({ hp: beforeReturn!.hp, id: beforeReturn!.id });
    expect(waiting.enemy).toMatchObject({
      engaged: false,
      hardpoints: beforeReturn!.enemy!.hardpoints,
      hp: beforeReturn!.enemy!.hp,
      lastSeen: null,
      returning: false,
    });

    let flight = model.state.flight!;
    flyTo(model, field);
    model.step(0.01, idle);
    expect(fieldRocks(flight, field.id)).toEqual([]);
    const actor = capitalBossActor(flight, id)!;
    const milestone = outcome === "salvaged" ? { firstHardpointLost: true as const } : {};
    if (outcome === "salvaged") {
      // Older saves had already opened the field through manual Salvage.
      actor.enemy!.disabled = true;
      actor.enemy!.salvaged = true;
      actor.enemy!.engaged = false;
      model.state.progress[2].claim = { ...claim, ...milestone, outcome, phase: "resolved" };
      openCartwheelClaimField(CONTENT, flight, claim);
      const paid = model.state.economy.stardust;
      const pending = flight.objects.filter(({ kind }) => kind === "pickup");
      model = relaunch(CONTENT, model.save());
      flight = model.state.flight!;
      expect(model.state.economy.stardust).toBe(paid);
      expect(flight.objects.filter(({ kind }) => kind === "pickup")).toEqual(pending);
    } else {
      flyTo(model, { x: actor.x + 300, y: actor.y });
      endArrivalGrace(flight);
      model.step(0.01, idle);
      expect(model.bossHud()).toMatchObject({ captain: "Captain Claim", id });
      hearCue(model, CARTWHEEL_CLAIM_CUES.approach);
      shootHull(flight, actor, 1000);
      flight.shots.push({ ...flight.shots.at(-1)!, id: "claim-second-hit" });
      model.step(0.000001, idle);
      expect(model.flightEvents.filter(({ type }) => type === "enemyDestroyed")).toEqual([
        { id, type: "enemyDestroyed" },
      ]);
      hearCue(model, CARTWHEEL_CLAIM_CUES.resolved);
    }
    expect(model.state.progress[2].claim).toEqual({
      ...claim,
      ...milestone,
      outcome,
      phase: "resolved",
    });
    expect(model.bossHud()).toBeNull();
    expect(model.map?.places.find((place) => place.id === field.id)).toMatchObject({
      ...claim.fieldSite,
      label: CARTWHEEL_FIELD_LABELS.open,
      objective: false,
      travel: false,
    });
    expect(model.state.progress[2].holodisk).toBe(false);
    flyTo(model, { x: field.x, y: field.y });
    model.step(0.01, idle);
    const rocks = fieldRocks(flight, field.id);
    expect(rocks.length).toBeGreaterThan(0);
    for (const rock of rocks) {
      const index = Number(rock.id.split(":").at(-1));
      expect(rock).toMatchObject(field.rocks[index]!);
    }
    const rock = rocks[0]!;
    flight.shots.push({
      damage: 1000,
      enemy: false,
      hitIds: flight.objects.filter((other) => other !== rock).map(({ id }) => id),
      id: "mine-open-field",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: rock.x,
      y: rock.y,
    });
    model.step(0.01, idle);
    expect(model.flightEvents).toContainEqual(
      expect.objectContaining({ id: rock.id, type: "asteroidDestroyed" }),
    );
    expect(flight.objects.some(({ role }) => role === "cargo")).toBe(true);

    flight.dangerFor = 0;
    model.returnHome();
    model = new GameModel(CONTENT, () => 907, SAVE_RESTORE, model.save());
    model.startGalaxy(2);
    expect(capitalBossActor(model.state.flight!, id)).toBeUndefined();
    expect(model.state.progress[2].claim).toEqual({
      ...claim,
      ...milestone,
      outcome,
      phase: "resolved",
    });
    flyTo(model, field);
    model.step(0.01, idle);
    expect(fieldRocks(model.state.flight!, field.id).length).toBeGreaterThan(0);
  },
);

function openVisitors(model: GameModel): void {
  const flight = model.state.flight!;
  flight.freshDistance =
    CONTENT.tuning.introFreshDistance + 4 * CONTENT.tuning.encounterFreshDistance;
  model.step(0.001, idle);
  flyTo(
    model,
    flight.objects.find(({ id }) => id === "visitors")!,
  );
  model.step(0.001, idle);
  model.interact();
  expect(model.state.dialogue?.context).toBe("visitors");
}

function meetVisitors(model: GameModel): void {
  openVisitors(model);
  model.choose("continue");
  flyTo(
    model,
    model.state.flight!.objects.find(({ id }) => id === "hub")!,
  );
  expect(model.state.progress[2].stage).toBe(4);
}

function finishBlockedReaction(model: GameModel): void {
  const scene = model.state.flight!.storyScene!;
  // Read the earlier blocked-approach reaction before asserting ordinary Dock readiness.
  for (let step = 0; step < 40 && scene.lineDue; step++) {
    if (model.conversation) {
      closeConversation(model);
    }
    model.step(0.05, idle);
  }
  expect(scene).toMatchObject({ id: "blocked", lineDue: false });
}

const LEGACY_MINING: GameContent = {
  ...CONTENT,
  tuning: { ...CONTENT.tuning, miningMilestones: [10, 20, 30] },
};

it("continues an unfinished legacy story at its next deposit without replaying earned stages", () => {
  const legacy = beginClaim(LEGACY_MINING);
  beatCarrierFixture(LEGACY_MINING, legacy);
  meetVisitors(legacy);
  const saved = legacy.save();
  const modern = relaunch(CONTENT, saved);
  const flight = modern.state.flight!;
  const progress = modern.state.progress[2];
  expect(progress).toEqual(legacy.state.progress[2]);
  expect(progress).toMatchObject({ deposited: 20, questComplete: false, stage: 4 });
  expect(flight.storyScene).toEqual(legacy.state.flight!.storyScene);
  expect(modern.map!.quests.find(({ kind }) => kind === "story")).toMatchObject({
    progress: "20 / 200",
  });
  flight.cargo = 179;
  giveHubOreFixture(modern);
  expect(progress).toMatchObject({ deposited: 199, questComplete: false, stage: 4 });
  expect(flight.storyScene?.id).toBe("blocked");
  flight.cargo = 1;
  giveHubOreFixture(modern);
  expect(progress).toMatchObject({ deposited: 200, questComplete: true, stage: 5 });
  expect(flight.storyScene).toMatchObject({ id: "docking", lineDue: true });

  // The same legacy starting point completed at the old threshold keeps that completion.
  const oldFlight = legacy.state.flight!;
  oldFlight.cargo = 10;
  giveHubOreFixture(legacy);
  legacy.undock();
  const completed = relaunch(CONTENT, legacy.save());
  expect(completed.state.progress[2]).toEqual(legacy.state.progress[2]);
  expect(completed.state.progress[2]).toMatchObject({
    deposited: 30,
    questComplete: true,
    stage: 5,
  });
  expect(completed.state.flight?.storyScene).toEqual(oldFlight.storyScene);
});

it.each([false, true])("uses 200 deposited Ore and zero cargo (prior line due: %s)", (due) => {
  let model = beginClaim();
  beatCarrierFixture(CONTENT, model);
  const flight = model.state.flight!;
  flyTo(
    model,
    flight.objects.find(({ id }) => id === "hub")!,
  );
  flight.cargo = 50;
  giveHubOreFixture(model);
  model.undock();
  expect(model.state.progress[2]).toMatchObject({ deposited: 200, questComplete: false, stage: 3 });
  if (due) {
    // An earlier save can hold Ada's line back past the last ore.
    flight.storyScene!.lineDue = true;
    const seen = model.state.seenConversations;
    seen.splice(seen.indexOf("chapter:cartwheel:firstDeposit"), 1);
  }
  openVisitors(model);
  model = relaunch(CONTENT, model.save());
  expect(model.state.dialogue?.context).toBe("visitors");
  expect(model.state.progress[2]).toMatchObject({ deposited: 200, questComplete: false, stage: 4 });
  expect(model.state.flight!.storyScene?.id).toBe("blocked");
  const marked = () =>
    model
      .targetMarkers({ height: 360, width: 720, x: 0, y: 0 })
      .map(({ id }) => id)
      .filter((id) => id === "miner" || id === "visitors");
  model.state.flight!.track = { id: "visitors", kind: "point" };
  const unheard = model.state.dialogue;
  model.state.dialogue = null;
  expect(marked()).toContain("visitors");
  model.state.dialogue = unheard;

  model.choose("continue");
  const resumed = model.state.flight!;
  expect(resumed.cargo).toBe(0);
  expect(model.state.dialogue).toBeNull();
  if (due) {
    expect(model.state.progress[2]).toMatchObject({ questComplete: false, stage: 4 });
    expect(resumed.storyScene).toMatchObject({ id: "blocked", lineDue: true });
    finishBlockedReaction(model);
  }
  expect(model.state.progress[2]).toMatchObject({ deposited: 200, questComplete: true, stage: 5 });
  expect(resumed.storyScene).toMatchObject({
    approach: { fraction: 0, phase: "meet" },
    id: "docking",
    lineDue: true,
  });
  expect(model.drainCompletionCues(resumed)).toEqual([{ kind: "quest" }]);
  // The visitors and the miner have left: nothing marks the points where they waited.
  expect(resumed.track).not.toEqual({ id: "visitors", kind: "point" });
  expect(marked()).toEqual([]);
  expect(resumed.objects.some(({ id }) => id === "visitors")).toBe(true);
  model.step(0.001, idle);
  expect(model.drainCompletionCues(resumed)).toEqual([]);
  const continued = relaunch(CONTENT, model.save());
  expect(continued.state.flight!.storyScene).toEqual(resumed.storyScene);
  expect(continued.drainCompletionCues(continued.state.flight)).toEqual([]);
});

it("starts the approach on Continue from an existing qualified save docked with zero cargo", () => {
  const model = beginClaim();
  beatCarrierFixture(CONTENT, model);
  meetVisitors(model);
  finishBlockedReaction(model);
  const flight = model.state.flight!;
  flight.dangerFor = 0;
  model.interact();
  expect(model.state.docked).toBe("hub");
  const saved = model.saveDocument();
  saved.progress[2].deposited = 225;

  const continued = relaunch(CONTENT, saved);
  expect(continued.state.docked).toBe("hub");
  expect(continued.state.flight!.cargo).toBe(0);
  expect(continued.state.progress[2]).toMatchObject({
    deposited: 225,
    questComplete: true,
    stage: 5,
  });
  expect(continued.state.flight!.storyScene).toMatchObject({
    approach: { fraction: 0, phase: "meet" },
    id: "docking",
    lineDue: true,
  });
});

it("hosts the authored docking exchange in station Talk through replay and Continue", () => {
  let model = beginClaim();
  beatCarrierFixture(CONTENT, model);
  let flight = model.state.flight!;
  const goTo = (id: string) => {
    const object = flight.objects.find((object) => object.id === id)!;
    flyTo(model, object);
  };
  meetVisitors(model);
  finishBlockedReaction(model);
  expect(model.contextAction).toBe("dock");
  const finalDeposit = CONTENT.tuning.miningMilestones[2];
  flight.cargo = finalDeposit - model.state.progress[2].deposited;
  giveHubOreFixture(model);
  expect(model.state.progress[2]).toMatchObject({
    deposited: finalDeposit,
    questComplete: true,
    stage: 5,
  });
  model.undock();

  const scene = flight.storyScene!;
  const { duration } = CARTWHEEL_STORY_SHIPS.scenes.docking;
  expect(scene).toEqual({
    approach: { fraction: 0, phase: "meet" },
    at: flight.time,
    id: "docking",
    lineDue: true,
  });
  const money = model.state.economy.stardust;
  flight.time = scene.at + duration;
  model.step(0.001, idle);
  expect(model.contextAction).toBeUndefined();
  model.interact();
  expect(model.state.dialogue).toBeNull();

  model = relaunch(CONTENT, model.save());
  flight = model.state.flight!;
  expect(flight.storyScene).toEqual(scene);
  expect(model.contextAction).toBeUndefined();
  expect(model.objective).toBe(CONTENT.chapters[2]!.objectives[5]);
  expect(model.map?.quests.find(({ kind }) => kind === "story")).toMatchObject({
    text: CONTENT.chapters[2]!.objectives[5],
  });

  const approach = relaunch(CONTENT, model.save());
  const staged = approach.state.flight!;
  expect(staged.storyScene?.approach?.phase).toBe("meet");
  const initialGuide = approach.indicatorTargets.find(({ id }) => id === "cartwheel:approach");
  expect(initialGuide).toBeDefined();
  flyCartwheelApproachFixture(approach);
  expect(staged.storyScene?.approach?.phase).toBe("return");
  expect(approach.indicatorTargets.find(({ id }) => id === "cartwheel:approach")).not.toEqual(
    initialGuide,
  );
  const returning = relaunch(CONTENT, approach.save());
  expect(returning.state.flight?.storyScene).toEqual(staged.storyScene);
  expect(returning.objective).toBe(CONTENT.chapters[2]!.objectives[5]);
  flyCartwheelApproachFixture(returning);
  expect(returning.state.flight?.storyScene?.approach).toEqual({ phase: "arrived" });
  expect(returning.objective).toBe(CONTENT.chapters[2]!.objectives[5]);
  expect(returning.map?.quests.find(({ kind }) => kind === "story")).toMatchObject({
    text: CONTENT.chapters[2]!.objectives[5],
  });
  expect(returning.contextAction).toBe("dock");

  flight.dangerFor = 0;
  model.returnHome();
  expect(model.state.progress[2].replayScene).toBe("docking");

  model = new GameModel(CONTENT, () => 907, SAVE_RESTORE, model.save());
  model.startGalaxy(2);
  flight = model.state.flight!;
  expect(model.state.progress[2].replayScene).toBe("docking");
  goTo("hub");
  expect(flight.storyScene).toBeUndefined();
  expect(model.contextAction).toBeUndefined();
  model.interact();
  expect(model.state.docked).toBeNull();
  model.step(0.001, idle);
  let replay = flight.storyScene!;
  expect(replay).toEqual({ at: flight.time, id: "docking", lineDue: true });
  expect(model.state.progress[2].replayScene).toBeUndefined();

  flight.time = replay.at + duration - 0.001;
  expect(model.contextAction).toBeUndefined();
  model.step(0.002, idle);
  expect(model.state.dialogue).toBeNull();
  expect(flight.storyScene).toBe(replay);
  expect(replay.lineDue).toBe(true);
  expect(model.contextAction).toBe("dock");

  const other = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    2,
    40_000,
    flight.player,
  ).find(
    (site) =>
      Math.hypot(site.x - flight.player.x, site.y - flight.player.y) > 2 * CONTENT.tuning.talkRange,
  )!;
  const station = ensureStation(CONTENT, other.id, flight)!;
  model.state.progress[2].stations.push(other.id);
  flyTo(model, { x: station.x + 1200, y: station.y });
  // Continue clears transient chatter from the Hub; keep unrelated lessons spent.
  model.state.seenConversations.push(
    ...CONVERSATIONS.map(({ id }) => id),
    `${id}:resolved`,
    `${id}:farewell`,
  );
  model = relaunch(CONTENT, model.save());
  flight = model.state.flight!;
  replay = flight.storyScene!;
  const marker = model.targetMarkers(GAME_AREA).find(({ id }) => id === other.id);
  expect(marker?.id).toBe(other.id);
  model.flightMarkerShown(marker!);
  flyTo(model, { x: station.x + 100, y: station.y });
  const sensed = pennyPoints(
    {
      flight,
      holodiskWaypoint: false,
      progress: model.state.progress[2],
      range: radarRanges(1).places,
      worldSide: flight.topology?.side,
    },
    flightLandmarkSites(flight),
  );
  model.state.seenConversations.push(...sensed.map((id) => pennyInstance(2, id)));
  const arrivalKey = `poi:arrival:2:${other.id}:0`;
  model.step(0.05, idle);
  expect(model.conversation).toMatchObject({
    ...poiDiscoveryPool(2, { id: other.id, kind: "station" })[0]!.lines[0],
    key: arrivalKey,
  });
  expect(replay.lineDue).toBe(true);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.docked).toBeNull();
  flight.dangerFor = 0;
  expect(model.contextAction).toBe("dock");
  model.interact();
  expect(model.state.docked).toBe(other.id);
  expect(model.state.dialogue).toBeNull();
  expect(replay.lineDue).toBe(true);
  model.undock();

  goTo("hub");
  flight.cargo = 2;
  expect(model.contextAction).toBe("dock");

  model = relaunch(CONTENT, model.save());
  flight = model.state.flight!;
  const time = flight.time;
  model.step(0.002, idle);
  expect(flight.time).toBeGreaterThan(time);
  expect(model.state.dialogue).toBeNull();
  expect(model.contextAction).toBe("dock");
  model.step(0.001, { ...idle, use: true });
  expect(model.state.docked).toBe("hub");
  expect(model.state.dialogue).toBeNull();
  expect(model.stationServices).toMatchObject({
    exchange: true,
    jobs: true,
    shop: [expect.any(String), expect.any(String)],
  });
  const start = model.stationTalk!.panel!;
  expect(start).toMatchObject({
    context: "approach",
    presentation: { category: "story" },
    text: CONTENT.chapters[2]!.dialogue.approach!.text,
  });
  expect(model.stationTalk?.panel).toBe(start);
  expect(model.shopGroups()).toBeDefined();
  expect(model.jobBoard().length).toBeGreaterThan(0);
  expect(model.stationTalk?.panel).toBe(start);
  expect(flight.storyScene?.talkPage).toBeUndefined();

  const oldSave = relaunch(CONTENT, model.save());
  expect(oldSave.state.dialogue).toBeNull();
  expect(oldSave.stationTalk?.panel).toEqual(start);
  model.chooseStationTalk(start, "continue");
  const narration = model.stationTalk!.panel!;
  expect(narration).toMatchObject({
    context: "approachDocking",
    text: CONTENT.chapters[2]!.dialogue.approachDocking!.text,
  });
  expect(model.state.dialogue).toBeNull();
  expect(flight.storyScene).toMatchObject({ lineDue: true, talkPage: "approachDocking" });
  model.chooseStationTalk(start, "continue");
  expect(model.stationTalk?.panel).toBe(narration);

  const saved = model.saveDocument();
  expect(restoreSave(saved)?.flight?.storyScene).toEqual(flight.storyScene);
  for (const bad of [
    { ...saved.flight!.storyScene, talkPage: "other" },
    { ...saved.flight!.storyScene, talkPage: "approach" },
    { ...saved.flight!.storyScene, lineDue: false },
    { ...saved.flight!.storyScene, id: "blocked" },
    { ...saved.flight!.storyScene, at: flight.time },
  ]) {
    expect(restoreSave({ ...saved, flight: { ...saved.flight, storyScene: bad } })).toBeNull();
  }

  model = relaunch(CONTENT, saved);
  flight = model.state.flight!;
  expect(model.state.docked).toBe("hub");
  expect(model.state.dialogue).toBeNull();
  expect(model.stationTalk?.panel).toEqual(narration);
  model.undock();
  expect(model.stationTalk).toBeNull();
  expect(model.contextAction).toBe("dock");
  model.interact();
  expect(model.stationTalk?.panel).toEqual(narration);
  expect(model.stationTalk?.panel).not.toBe(narration);

  model.chooseStationTalk(model.stationTalk!.panel!, "continue");
  const thanks = model.stationTalk!.panel!;
  expect(thanks).toMatchObject({
    context: "approachThanks",
    text: CONTENT.chapters[2]!.dialogue.approachThanks!.text,
  });
  expect(relaunch(CONTENT, model.save()).stationTalk?.panel).toEqual(thanks);
  model.chooseStationTalk(thanks, "continue");
  const gift = model.stationTalk!.panel!;
  expect(gift).toMatchObject({ context: "approachGift" });
  expect(relaunch(CONTENT, model.save()).stationTalk?.panel).toEqual(gift);
  model.chooseStationTalk(thanks, "continue");
  expect(model.state.progress[2].holodisk).toBe(false);
  model.chooseStationTalk(gift, "continue");
  expect(model.state.docked).toBeNull();
  expect(model.screen).toBe("story");
  readStory(model);
  expect(model.state.progress[2].holodisk).toBe(true);
  expect(flight.storyScene?.lineDue).toBe(false);
  expect(flight.storyScene?.talkPage).toBeUndefined();
  expect(model.state.economy.stardust).toBe(money);
  expect(model.state.progress[2]).toMatchObject({
    deposited: finalDeposit,
    questComplete: true,
    stage: 5,
  });

  expect(model.contextAction).toBe("dock");
  model.interact();
  expect(model.state.docked).toBe("hub");
  declineFriendStory(model);
  expect(model.stationTalk?.panel).toMatchObject({ context: "approach", finished: {} });
  expect(model.state.progress[2].claim?.phase).toBe("resolved");
});
