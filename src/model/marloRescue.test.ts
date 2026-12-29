import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS, INTERACTION_COPY, MARLO_FLIGHT_COPY } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { WEAPON_REACH } from "../data/weaponCatalog.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, namedRow } from "../testing/markdownTable.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { GameModel } from "./game/gameModel.ts";
import { ambientSecondThread } from "./poiDiscourse.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";

// Marlo's rescue (gameplay/rules.md, gameplay/player-copy.md "3.callOut" to "3.freed").

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const RANGE = CONTENT.tuning.whaleCallOutRange;
const TALK = CONTENT.tuning.talkRange - 10;
const CALL = MARLO_FLIGHT_COPY.callOut.map(({ text }) => text);
const THANKS = MARLO_FLIGHT_COPY.rocksCleared[0].text;
const ringed = ({ id }: SpaceObject) => id.startsWith("whale-debris:");
const flightOf = (model: GameModel) => model.state.flight!;
const progressOf = (model: GameModel) => model.state.progress[3];
const rocks = (model: GameModel) => flightOf(model).objects.filter(ringed);
const whaleOf = (flight: FlightState) => flight.objects.find(({ id }) => id === "whale")!;

function launch(seed = 3, prepare = (model: GameModel) => model): GameModel {
  seedLaunches(seed * 7907);
  const model = prepare(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.state.achievements.unlocked.push("newNavigator");
  model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
  board(model);
  return model;
}

function board(model: GameModel): void {
  model.startGalaxy(3);
  model.step(0.01, IDLE);
}

const shotAt = ({ x, y }: { x: number; y: number }, enemy = false) => ({
  damage: 5,
  enemy,
  hitIds: [],
  id: "test-shot",
  life: 1,
  piercing: false,
  velocity: { x: 0, y: 0 },
  x,
  y,
});

/** Ada at `distance` from Marlo, with nothing near but him and his rocks. */
function place(model: GameModel, distance: number): void {
  const flight = flightOf(model);
  const whale = whaleOf(flight);
  flight.player = { x: whale.x - distance, y: whale.y };
  flight.velocity = { x: 0, y: 0 };
}

function step(model: GameModel, seconds = 0.05): void {
  const flight = flightOf(model);
  flight.objects = flight.objects.filter((o) => o.id === "whale" || ringed(o));
  flight.shots = [];
  flight.dangerFor = 0;
  flight.velocity = { x: 0, y: 0 };
  model.step(seconds, IDLE);
}

/** Marlo's and Ada's rescue lines shown over `seconds`, in order, each once as it comes up. */
function listen(model: GameModel, seconds = 14): string[] {
  const heard: string[] = [];
  const authored: readonly string[] = [...CALL, THANKS];
  let shown = "";
  for (let time = 0; time < seconds; time += 0.1) {
    step(model, 0.1);
    model.dismissNotice();
    const line = model.conversation;
    const key = line ? `${line.key}|${line.text}` : "";
    if (line && key !== shown && authored.includes(line.text)) {
      heard.push(line.text);
    }
    shown = key;
  }
  return heard;
}

/** Breaks `count` of the rocks as Ada's shots do, then steps the flight once. */
function clear(model: GameModel, count = Infinity): void {
  const flight = flightOf(model);
  for (const rock of rocks(model).slice(0, count)) {
    rock.hp = 1;
    flight.objects = flight.objects.filter((o) => o.id === "whale" || ringed(o));
    flight.shots = [shotAt(rock)];
    model.step(0.01, IDLE);
  }
}

function talk(model: GameModel): string | undefined {
  for (let tries = 0; tries < 20 && model.contextAction !== "talk"; tries++) {
    place(model, TALK);
    step(model);
  }
  model.interact();
  return model.state.dialogue?.context;
}

function leave(model: GameModel): void {
  flightOf(model).dangerFor = 0;
  model.returnHome();
  model.state.dialogue = null;
  board(model);
}

describe("Marlo's rescue", () => {
  it("uses Gameplay's words and distance", () => {
    const copy = gameplayDoc("player-copy.md");
    const section = (name: string) => {
      const start = copy.indexOf(`### ${name}`);
      expect(start, name).toBeGreaterThan(0);
      return copy.slice(start, copy.indexOf("\n### ", start + 1));
    };
    const quoted = (text: string) =>
      [...text.matchAll(/^- (Ada|Marlo): "(.+)"$/gmu)].map(([, name, line]) => [
        name!.toLowerCase(),
        line,
      ]);
    const said = (lines: readonly { speaker: string; text: string }[]) =>
      lines.map(({ speaker, text }) => [speaker.toLowerCase(), text]);
    expect(said(MARLO_FLIGHT_COPY.callOut)).toEqual(quoted(section("3.callOut")));
    expect(said(MARLO_FLIGHT_COPY.rocksCleared)).toEqual(quoted(section("3.rocksCleared")));
    const freed = quoted(section("3.freed"));
    const meeting = ["3.freedMeeting", "3.freedReply"].flatMap(
      (key) => INTERACTION_COPY[key]!.lines,
    );
    expect(said(meeting)).toEqual([...freed.slice(0, 2), ...freed.slice(3)]);
    expect(said(INTERACTION_COPY["3.freed"]!.lines)).toEqual(freed.slice(2));
    expect(RANGE).toBe(
      Number(
        namedRow(
          gameplayDoc("rules.md"),
          "Distance to Marlo at which the call-out plays, world units",
        ).Value,
      ),
    );
  });

  it("begins with one call for help, outside every weapon's reach of the rocks", () => {
    const model = launch();
    const outer = Math.max(...CONTENT.tuning.whaleDebris.map(({ distance }) => distance)) + 110;
    expect(RANGE - outer).toBeGreaterThan(Math.max(...Object.values(WEAPON_REACH.ada)));
    place(model, RANGE + 5);
    expect(listen(model, 2)).toEqual([]);
    expect(progressOf(model)).toMatchObject({ introduced: false, stage: 0 });
    place(model, RANGE - 5);
    expect(listen(model)).toEqual(CALL);
    expect(progressOf(model)).toMatchObject({ introduced: true, marloUnmet: true, stage: 1 });
    expect(model.objective).toBe("Shoot the rocks trapping Marlo");
    place(model, RANGE + 400);
    listen(model, 1);
    place(model, RANGE - 100);
    expect(listen(model, 5)).toEqual([]);
  });

  it("takes turns with a fight's warning, and drops the call if Ada has flown off", () => {
    // The warning goes on only while drones press Ada, and the fixed layout has some by Marlo.
    const model = launch(3, onFixedLayouts);
    const flight = flightOf(model);
    endArrivalGrace(flight);
    const heard: string[] = [];
    /** Enemy fire beside Ada with the shield nearly gone. */
    const fight = (distance: number, seconds: number) => {
      for (let time = 0; time < seconds; time += 0.1) {
        place(model, distance);
        flight.shield = 1;
        flight.objects = flight.objects.filter((o) => o.id === "whale" || ringed(o));
        flight.shots = [shotAt({ x: flight.player.x - 200, y: flight.player.y }, true)];
        model.step(0.1, IDLE);
        model.dismissNotice();
        const text = model.conversation?.text;
        if (text && text !== heard.at(-1)) {
          heard.push(text);
        }
      }
    };
    const warnings = CONVERSATIONS.filter(({ priority }) => priority === "warning").map(
      ({ lines }) => lines[0]!.text,
    );
    for (let tries = 0; tries < 300 && !warnings.includes(heard.at(-1) ?? ""); tries++) {
      fight(RANGE + 50, 0.1);
    }
    const warning = heard.at(-1)!;
    expect(warnings).toContain(warning);
    heard.splice(0, heard.length - 1);
    fight(RANGE - 50, 16);
    // The call sets the warning aside, which goes on after it.
    expect(heard.slice(0, 4)).toEqual([warning, ...CALL, warning]);
    expect(heard.filter((text) => CALL.some((line) => line === text))).toEqual(CALL);

    const waiting = launch();
    place(waiting, RANGE - 50);
    step(waiting);
    expect(flightOf(waiting).marlo).toBeUndefined();
    place(waiting, RANGE + 300);
    expect(listen(waiting, 5)).toEqual([]);
    place(waiting, RANGE - 50);
    expect(listen(waiting)).toEqual(CALL);
  });

  it.each([
    ["near", TALK],
    ["far away", RANGE + 900],
  ])("thanks Ada once as the last rock breaks, with Ada %s", (_, distance) => {
    const model = launch();
    place(model, distance);
    if (distance > RANGE) {
      expect(progressOf(model).introduced).toBe(false);
    }
    clear(model, 5);
    expect(progressOf(model).stage).toBeLessThan(2);
    clear(model);
    expect(progressOf(model)).toMatchObject({ introduced: true, marloUnmet: true, stage: 2 });
    expect(model.objective).toBe("Talk with Marlo");
    // A call for help still showing gives way at once.
    expect(model.conversation).toMatchObject({ name: "Marlo", text: THANKS });
    expect(listen(model).filter((text) => text !== THANKS)).toEqual([]);
    expect(listen(model, 5)).toEqual([]);
    expect(talk(model)).toBe("freedMeeting");
    model.choose("continue");
    expect(model.state.dialogue?.context).toBe("freedReply");
    model.choose("continue");
    expect(model.state.dialogue).toBeNull();
    expect(progressOf(model).stage).toBe(3);
    expect(talk(model)).toBe("freed");
  });

  it("asks in the words for an earlier talk once Ada has talked", () => {
    const model = launch();
    expect(talk(model)).toBe("whale");
    model.choose("continue");
    // The talk stands in for the call.
    expect(listen(model, 4)).toEqual([]);
    expect(talk(model)).toBe("trapped");
    model.choose("continue");
    clear(model);
    expect(listen(model)).toEqual([THANKS]);
    expect(talk(model)).toBe("freed");
  });

  it("ends a call for help that shows when Ada talks", () => {
    const model = launch();
    for (let tries = 0; tries < 60 && model.conversation?.text !== CALL[0]; tries++) {
      place(model, TALK);
      step(model);
    }
    expect(model.conversation?.text).toBe(CALL[0]);
    expect(talk(model)).toBe("whale");
    model.choose("continue");
    expect(listen(model, 5)).toEqual([]);
  });

  it("holds the thanks over a panel and through Continue, until a Talk says it", () => {
    const model = launch();
    clear(model);
    // Saved before the box has shown it.
    expect(flightOf(model).marlo?.thanksDue).toBe(true);
    const continued = relaunch(CONTENT, model.save());
    expect(listen(continued)).toEqual([THANKS]);
    const again = relaunch(CONTENT, continued.save());
    expect(listen(again, 4)).toEqual([]);
    const early = relaunch(CONTENT, model.save());
    expect(talk(early)).toBe("freedMeeting");
    early.choose("continue");
    early.choose("continue");
    expect(listen(early, 4)).toEqual([]);
  });

  it("continues from every point without repeating or losing a line", () => {
    const before = launch();
    place(before, RANGE + 50);
    step(before);
    const called = relaunch(CONTENT, before.save());
    place(called, RANGE - 50);
    expect(listen(called)).toEqual(CALL);
    const after = relaunch(CONTENT, called.save());
    expect(after.state).toEqual(called.state);
    expect(listen(after, 4)).toEqual([]);
    clear(after, 3);
    const partly = relaunch(CONTENT, after.save());
    expect(rocks(partly)).toHaveLength(3);
    expect(listen(partly, 4)).toEqual([]);
    clear(partly);
    expect(listen(partly)).toEqual([THANKS]);
    expect(talk(partly)).toBe("freedMeeting");
  });

  it("starts each later flight at the step Ada left, at the same place", () => {
    const model = launch();
    const { x, y } = whaleOf(flightOf(model));
    place(model, RANGE - 50);
    expect(listen(model)).toEqual(CALL);
    clear(model, 2);
    leave(model);
    expect(whaleOf(flightOf(model))).toMatchObject({ x, y });
    expect(rocks(model)).toHaveLength(CONTENT.tuning.whaleDebris.length);
    expect(model.objective).toBe("Shoot the rocks trapping Marlo");
    expect(flightOf(model).track).toEqual({ kind: "story" });
    place(model, RANGE - 50);
    expect(listen(model)).toEqual(CALL);
    clear(model);
    leave(model);
    expect(rocks(model)).toEqual([]);
    expect(whaleOf(flightOf(model))).toMatchObject({ x, y });
    place(model, RANGE - 50);
    expect(listen(model, 5)).toEqual([]);
    expect(talk(model)).toBe("freedMeeting");
  });

  it("tracks the story when the quest begins, but leaves a track on something else", () => {
    const flown = flightOf(launch());
    const [station] = worldStationsNear(flightStationContext(flown), ECONOMY, 3, 40_000, {
      x: 0,
      y: 0,
    });
    const point = { id: station!.id, kind: "point" } as const;
    for (const [track, called, talked] of [
      [undefined, { kind: "story" }, { kind: "story" }],
      [{ id: "whale", kind: "point" } as const, { kind: "story" }, { kind: "story" }],
      [point, point, { kind: "story" }],
    ] as const) {
      const model = launch();
      const flight = flightOf(model);
      if (track) {
        flight.track = track;
      } else {
        delete flight.track;
      }
      place(model, RANGE - 50);
      step(model);
      expect(progressOf(model).stage).toBe(1);
      expect(flight.track).toEqual(called);
      talk(model);
      expect(flight.track).toEqual(talked);
    }
  });

  it("reads an earlier save's meeting as a talk, and its broken rocks as thanked", () => {
    const model = launch();
    clear(model);
    const old = JSON.parse(model.save()) as Record<string, unknown>;
    const edit = (introduced: boolean) => {
      const save = structuredClone(old) as {
        flight: Partial<FlightState>;
        progress: Record<number, Partial<GameModel["state"]["progress"][3]>>;
      };
      delete save.flight.marlo;
      delete save.progress[3]!.marloUnmet;
      save.progress[3]!.introduced = introduced;
      return relaunch(CONTENT, JSON.stringify(save));
    };
    for (const introduced of [true, false]) {
      const earlier = edit(introduced);
      expect(progressOf(earlier)).toMatchObject({ introduced, stage: 2 });
      place(earlier, RANGE - 50);
      expect(listen(earlier, 5)).toEqual([]);
      expect(talk(earlier)).toBe(introduced ? "freed" : "freedMeeting");
    }
  });

  it("frees Marlo only by breaking his own rocks", () => {
    const model = launch();
    const flight = flightOf(model);
    const whale = whaleOf(flight);
    flight.objects = [
      whale,
      { hp: 1, id: "loose", kind: "debris", radius: 12, x: whale.x, y: whale.y + 600 },
    ];
    flight.shots = [shotAt({ x: whale.x, y: whale.y + 600 })];
    place(model, RANGE + 200);
    model.step(0.01, IDLE);
    expect(flight.objects.some(({ id }) => id === "loose")).toBe(false);
    expect(progressOf(model).stage).toBe(0);
  });

  it("counts only a talk as Ada's meeting with him", () => {
    const model = launch();
    place(model, RANGE - 50);
    step(model);
    expect(ambientSecondThread(3, progressOf(model))).toBeUndefined();
    talk(model);
    expect(ambientSecondThread(3, progressOf(model))).toBe(false);
  });

  it("names Marlo wherever the player reads his place, once Ada knows it", () => {
    const table = gameplayDoc("rules.md").match(/^\| Whirlpool \| Whale \(.+?\) +\| (\w+) /mu);
    const name = table![1]!;
    expect(gameplayDoc("rules.md")).toContain(`Marlo's marker and Map entry read "${name}".`);
    const model = launch();
    const flight = flightOf(model);
    const marker = () => model.targetMarkers(GAME_AREA).find(({ id }) => id === "whale");
    const entry = () => model.map!.places.find(({ id }) => id === "whale");
    // Only sensed, he is an unknown place like any other.
    delete flight.track;
    place(model, RANGE + 300);
    progressOf(model).markerKnowledge = { whale: "sensed" };
    expect(marker()).toMatchObject({ identified: false });
    const unknown = model.markerDetails(marker()!);
    expect(unknown).toMatchObject({ kind: "point", point: { identified: false } });
    expect(unknown?.point.label).toBeUndefined();
    expect(JSON.stringify([marker(), entry() ?? null])).not.toContain(name);

    const spoken: string[] = [];
    const read = (distance: number) => {
      place(model, distance);
      for (const track of [{ kind: "story" }, { id: "whale", kind: "point" }] as const) {
        flight.track = track;
        step(model);
        expect(marker()).toMatchObject({ identified: true, trackedLabel: name });
        expect(model.markerDetails(marker()!)?.point.label).toBe(name);
        expect(entry()).toMatchObject({ identified: true, label: name });
        expect(
          JSON.stringify([model.quests, model.map, model.targetMarkers(GAME_AREA)]),
        ).not.toMatch(/\bWhale\b(?! family)|[Tt]he whale\b(?! family)/u);
      }
    };
    talk(model);
    expect(model.state.dialogue?.title).toBe(name);
    model.choose("continue");
    read(TALK);
    read(RANGE);
    place(model, TALK);
    clear(model);
    for (let time = 0; time < 25; time += 0.1) {
      step(model, 0.1);
      const text = model.conversation?.text;
      if (text && text !== spoken.at(-1)) {
        spoken.push(text);
      }
    }
    expect(spoken).toContain(`Next stop, ${name}.`);
    expect(spoken.join("\n")).not.toMatch(/whale/iu);
  });
});
