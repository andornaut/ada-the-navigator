import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING, CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { SETTLER_GREETING, settlerGreetingId } from "../data/keepers.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { settlementsNear } from "./andromeda/places/index.ts";
import { pennyInstance, pennyPoints } from "./conversations/flight/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightLandmarkSites } from "./landmarks.ts";

// The settlers' greeting (gameplay/rules.md "Species and greeters", gameplay/player-copy.md
// "Greeters"): two lines by Settler the first time Ada is within Talk range of a settlement,
// once per settlement, saved, and cleared by Restart.

const MEETING = "meeting:5:munix";
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const range = CONTENT.tuning.talkRange;
/** Long enough for a line that waited out the gap behind another exchange to finish. */
const PATIENCE = CONVERSATION_TUNING.gapSeconds * 3;

interface Heard {
  readonly key: string;
  readonly name: string;
  readonly speaker: string;
  readonly text: string;
}

/** An Andromeda flight whose authored conversations, all but `unseen`, were already seen. */
function launch(unseen: readonly string[] = []): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  board(model, unseen);
  return model;
}

function board(model: GameModel, unseen: readonly string[] = []): void {
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  if (!model.state.achievements.unlocked.includes("newNavigator")) {
    model.state.achievements.unlocked.push("newNavigator");
  }
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.state.seenConversations.push(
    ...CONVERSATIONS.map(({ id }) => id).filter((id) => !unseen.includes(id)),
  );
  model.startGalaxy(5);
}

/** Two verified settlements, too far apart to share a Talk range. */
function twoSettlements(): readonly [Vec & { id: string }, Vec & { id: string }] {
  const sites = settlementsNear(ECONOMY, 50_000, { x: 0, y: 0 });
  const first = sites[0]!;
  const second = sites.find((site) => Math.hypot(site.x - first.x, site.y - first.y) > range * 4)!;
  expect(second).toBeDefined();
  return [first, second];
}

/**
 * Clears what a parked flight would otherwise have to resolve or be warned about, and Penny's
 * lines for every nearby point but `sensing`.
 */
function calm(model: GameModel, sensing?: string): void {
  const flight = model.state.flight!;
  for (const { id, kind } of flight.objects) {
    if (kind === "enemy") {
      flight.world.notables[id] = null;
    }
  }
  flight.objects = flight.objects.filter(
    ({ kind }) => kind !== "enemy" && kind !== "rock" && kind !== "debris",
  );
  flight.shots = flight.shots.filter((shot) => !shot.enemy);
  flight.dangerFor = 0;
  const sensed = pennyPoints(
    {
      flight,
      holodiskWaypoint: false,
      progress: model.state.progress[5],
      worldSide: flight.topology?.side,
    },
    flightLandmarkSites(flight),
  );
  for (const point of sensed) {
    const id = pennyInstance(5, point);
    if (point !== sensing && !model.state.seenConversations.includes(id)) {
      model.state.seenConversations.push(id);
    }
  }
}

function moveTo(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: point.x, y: point.y };
  flight.velocity = { x: 0, y: 0 };
  calm(model);
  model.step(0.001, idle);
  model.dismissNotice();
}

/**
 * Steps idle play, letting each line run out on its own, and returns every line shown in order.
 * It stops once `until` holds, or after `seconds`.
 */
function listen(
  model: GameModel,
  seconds = PATIENCE,
  until: (heard: readonly Heard[]) => boolean = () => false,
): Heard[] {
  const heard: Heard[] = [];
  for (let waited = 0; waited < seconds && !until(heard); waited += 0.25) {
    calm(model);
    model.step(0.25, idle);
    model.dismissNotice();
    const line = model.conversation;
    if (line && heard.at(-1)?.key !== line.key) {
      heard.push({ key: line.key, name: line.name, speaker: line.speaker, text: line.text });
    }
  }
  return heard;
}

/** The lines heard of one settlement's greeting, or of any settlement's. */
const greeted = (heard: readonly Heard[], id = ""): Heard[] =>
  heard.filter(({ key }) => key.startsWith(id ? `${settlerGreetingId(id)}:` : "greeting:"));

/** Listens until the settlement's greeting has shown both lines and left the box. */
function hearGreeting(model: GameModel, id: string): Heard[] {
  return listen(
    model,
    PATIENCE,
    (heard) =>
      greeted(heard, id).length === SETTLER_GREETING.length &&
      !model.conversation?.key.startsWith(settlerGreetingId(id)),
  );
}

describe("the settlers' greeting", () => {
  it("plays both lines in order, by Settler, on Ada's first approach, and leaves her flying", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, { x: site.x + range - 1, y: site.y });
    expect(greeted(hearGreeting(model, site.id))).toEqual(
      SETTLER_GREETING.map((text, index) => ({
        key: `${settlerGreetingId(site.id)}:${index}`,
        name: "Settler",
        speaker: "settlementGreeter",
        text,
      })),
    );
    expect(model.state.seenConversations).toContain(settlerGreetingId(site.id));
    expect(model.state.dialogue).toBeNull();
    expect(model.state.docked).toBeNull();
    expect(model.screen).toBe("space");
  });

  it("stays quiet outside Talk range and at a place that is no verified settlement", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, { x: site.x + range + 1, y: site.y });
    expect(greeted(listen(model))).toEqual([]);
    const flight = model.state.flight!;
    flight.objects.push({
      hp: 1,
      id: "settlement:invented",
      kind: "destination",
      radius: 30,
      x: flight.player.x,
      y: flight.player.y,
    });
    expect(greeted(listen(model))).toEqual([]);
    expect(model.state.seenConversations.filter((id) => id.startsWith("greeting:"))).toEqual([]);
  });

  it("greets once: a return to the same settlement is quiet", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, site);
    expect(greeted(hearGreeting(model, site.id))).toHaveLength(2);
    moveTo(model, { x: site.x + range * 3, y: site.y });
    listen(model, 1);
    moveTo(model, site);
    expect(greeted(listen(model))).toEqual([]);
  });

  it("greets at each settlement, each saved under its own place", () => {
    const model = launch();
    const [first, second] = twoSettlements();
    moveTo(model, first);
    expect(greeted(hearGreeting(model, first.id), first.id)).toHaveLength(2);
    expect(model.state.seenConversations).not.toContain(settlerGreetingId(second.id));
    moveTo(model, second);
    const heard = greeted(hearGreeting(model, second.id));
    expect(heard.map(({ key, text }) => [key, text])).toEqual(
      SETTLER_GREETING.map((text, index) => [`${settlerGreetingId(second.id)}:${index}`, text]),
    );
    expect(model.state.seenConversations).toEqual(
      expect.arrayContaining([settlerGreetingId(first.id), settlerGreetingId(second.id)]),
    );
  });

  it("keeps a settlement's greeting seen through Continue, and still owes the others", () => {
    const model = launch();
    const [first, second] = twoSettlements();
    moveTo(model, first);
    expect(greeted(hearGreeting(model, first.id))).toHaveLength(2);
    const continued = relaunch(CONTENT, model.save());
    expect(continued.state.seenConversations).toContain(settlerGreetingId(first.id));
    moveTo(continued, first);
    expect(greeted(listen(continued))).toEqual([]);
    moveTo(continued, second);
    expect(greeted(hearGreeting(continued, second.id), second.id)).toHaveLength(2);
  });

  it("greets again in the campaign that follows Restart", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, site);
    expect(greeted(hearGreeting(model, site.id))).toHaveLength(2);
    model.backToTitle();
    model.restart();
    expect(model.state.seenConversations).toEqual([]);
    board(model);
    moveTo(model, site);
    expect(greeted(hearGreeting(model, site.id)).map(({ text }) => text)).toEqual([
      ...SETTLER_GREETING,
    ]);
  });

  it("waits for the Munix meeting and the gap after whatever spoke before it", () => {
    const model = launch([MEETING]);
    const [site] = twoSettlements();
    const meeting = CONVERSATIONS.find(({ id }) => id === MEETING)!;
    const greeting = settlerGreetingId(site.id);
    moveTo(model, site);
    const order: string[] = [];
    let othersLastShown = 0;
    let started: number | undefined;
    for (let waited = 0.25; waited < PATIENCE * 2 && started === undefined; waited += 0.25) {
      calm(model);
      model.step(0.25, idle);
      model.dismissNotice();
      const key = model.conversation?.key;
      if (key?.startsWith(greeting)) {
        started = waited;
      } else if (key) {
        othersLastShown = waited;
        // The greeting is not counted as seen while it waits.
        expect(model.state.seenConversations).not.toContain(greeting);
      }
      if (key && order.at(-1) !== key) {
        order.push(key);
      }
    }
    const meetingKeys = meeting.lines.map((_, index) => `${MEETING}:${index}`);
    expect(order.filter((key) => key.startsWith(MEETING))).toEqual(meetingKeys);
    expect(order.at(-1)).toBe(`${greeting}:0`);
    // A quarter-second step bounds how late the test sees the earlier line end.
    expect(started! - othersLastShown).toBeGreaterThanOrEqual(
      CONVERSATION_TUNING.gapSeconds - 0.25,
    );
  });

  it("is dismissed whole by a tap, like any flight conversation, and stays seen", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, site);
    listen(model, PATIENCE, (heard) => greeted(heard, site.id).length === 1);
    expect(model.conversation?.text).toBe(SETTLER_GREETING[0]);
    model.dismissConversation();
    expect(model.conversation).toBeNull();
    expect(greeted(listen(model))).toEqual([]);
    expect(model.state.seenConversations).toContain(settlerGreetingId(site.id));
  });

  it("drops a greeting Ada flew away from before it showed, and plays it on her return", () => {
    const model = launch([MEETING]);
    const [site] = twoSettlements();
    moveTo(model, site);
    // The greeting queues behind the meeting; Ada leaves before its turn.
    listen(model, PATIENCE, () => model.conversation?.key.startsWith(MEETING) === true);
    moveTo(model, { x: site.x + range * 3, y: site.y });
    expect(greeted(listen(model, PATIENCE * 2))).toEqual([]);
    expect(model.state.seenConversations).not.toContain(settlerGreetingId(site.id));
    moveTo(model, site);
    expect(greeted(hearGreeting(model, site.id))).toHaveLength(2);
  });

  it("closes when Ada leaves Talk range mid-greeting, as an approach line does", () => {
    const model = launch();
    const [site] = twoSettlements();
    moveTo(model, site);
    listen(model, PATIENCE, (heard) => greeted(heard, site.id).length === 1);
    moveTo(model, { x: site.x + range * 3, y: site.y });
    expect(model.conversation).toBeNull();
    moveTo(model, site);
    expect(greeted(listen(model))).toEqual([]);
  });

  it("counts as the marked visit's approach line, which speaks on a later visit", () => {
    const model = launch();
    const [site] = twoSettlements();
    const flight = model.state.flight!;
    const arrival = `poi:arrival:5:${site.id}:0`;
    // Ada's remark on first sighting the settlement is the same pool's discovery line.
    model.state.seenConversations.push(`poi:5:storyPlace:settlement:${site.id}`);
    // Penny senses the settlement from afar, which gives it the marker a visit needs.
    flight.player = { x: site.x - 600, y: site.y };
    for (let step = 0; step < 40 && !model.conversation?.key.startsWith("penny:"); step++) {
      calm(model, site.id);
      model.step(0.05, idle);
    }
    expect(model.conversation?.key).toBe(`${pennyInstance(5, site.id)}:0`);
    model.pennyNoticeDisplayed(model.conversation!.key);
    model.dismissConversation();
    model.state.progress[5].known.push(site.id);
    const approach = (): string[] => {
      moveTo(model, { x: site.x - 600, y: site.y });
      const marker = model.targetMarkers(GAME_AREA).find(({ id }) => id === site.id);
      expect(marker?.id).toBe(site.id);
      model.flightMarkerShown(marker!);
      moveTo(model, site);
      return listen(model, PATIENCE * 2).map(({ key }) => key);
    };
    expect(approach()).toEqual([0, 1].map((line) => `${settlerGreetingId(site.id)}:${line}`));
    expect(approach()).toEqual([arrival]);
  });
});
