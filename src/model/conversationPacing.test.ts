import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import {
  CONVERSATION_TUNING,
  type ConversationLine,
  CONVERSATIONS,
} from "../data/conversations.ts";
import { FLIGHT_GUIDANCE_COPY } from "../data/flightGuidance.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { ConversationDirector, type ConversationFacts } from "./conversations/flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import type { SpaceObject } from "./types.ts";

// The conversation gap and repeat memory (gameplay/rules.md "Astra and Penny in flight").
const { gapSeconds, repeatDistance, repeatSeconds } = CONVERSATION_TUNING;

const calm: ConversationFacts = {
  aimed: false,
  capitalInSight: false,
  collectedStardust: false,
  docked: false,
  dronesNear: false,
  encounters: [],
  frigatesInSight: [],
  guardCues: [],
  heavyDisabled: false,
  holodisks: 0,
  inCurrent: false,
  inDanger: false,
  jobMoments: [],
  moved: false,
  newStation: false,
  newlyMapped: [],
  pennyPoints: [],
  position: { x: 0, y: 0 },
  shieldFraction: 1,
  stardustInSight: false,
  stationsDiscovered: [],
  stationsNear: [],
  world: {},
};
const lessonsHeard = ["lesson:move", "lesson:aim", "lesson:stardust", "lesson:dock"];
// Galaxy one's arrival, lessons and quiet pool, heard, so a quiet minute brings no line.
const heardInOne = [...lessonsHeard, "arrival:1", "quiet:1:lonely", "quiet:1:tail", "quiet:1:name"];
// A shuffle that keeps each pool in the copy's order.
const inOrder = () => 1 - 1e-9;
const far: Vec = { x: repeatDistance, y: 0 };

/** A director flying in galaxy, with the data conversations when given. */
function director(
  galaxy: GalaxyNumber = 1,
  conversations: typeof CONVERSATIONS = [],
  seen: string[] = [],
) {
  const talk = new ConversationDirector(conversations, [...seen], inOrder);
  talk.beginFlight(galaxy);
  return talk;
}
/** Steps in slices of at most 0.05 s, returning each line that first shows meanwhile. */
function run(
  talk: ConversationDirector,
  seconds: number,
  facts: Partial<ConversationFacts> = {},
): string[] {
  const shown: string[] = [];
  let last = key(talk);
  for (let left = seconds; left > 1e-9; left -= 0.05) {
    talk.step(Math.min(0.05, left), null, { ...calm, ...facts });
    const now = key(talk);
    if (now !== null && now !== last) {
      shown.push(now);
    }
    last = now;
  }
  return shown;
}
const key = (talk: ConversationDirector) =>
  talk.showing && `${talk.showing.instance}:${talk.showing.lineIndex}`;
const text = (talk: ConversationDirector) => talk.showing?.line.text;
/** Taps the whole conversation showing away. */
const tap = (talk: ConversationDirector) => talk.skip();
const astra = (words: string): ConversationLine => ({ speaker: "astra", text: words });
/** Gap-paced arrival lore at a place, as an ordinary point of interest gives it. */
const lore = (talk: ConversationDirector, place: string, words = `${place} lore.`) =>
  talk.poiArrival(place, astra(words), {});
/** Astra's ore cue for one shortage, as the game offers it. */
const oreCue = (talk: ConversationDirector, relevant: () => boolean = () => true) =>
  talk.flightGuidance({ id: "guidance:shieldOre", relevant }, FLIGHT_GUIDANCE_COPY.shieldOre);

describe("conversation gap", () => {
  it("starts the next conversation the gap after the previous one ends", () => {
    const talk = director();
    lore(talk, "first");
    run(talk, 0.05);
    expect(text(talk)).toBe("first lore.");
    lore(talk, "second");
    run(talk, 2);
    expect(text(talk)).toBe("first lore.");
    tap(talk);
    expect(run(talk, gapSeconds - 0.1)).toEqual([]);
    run(talk, 0.1);
    expect(text(talk)).toBe("second lore.");
  });

  it("counts the gap from the end of a line that ran its full time", () => {
    const talk = director();
    lore(talk, "first");
    lore(talk, "second");
    // The first line shows for its reading time, then the gap runs from its end.
    const shown = run(talk, 3 + "first lore.".length * 0.05 + gapSeconds - 0.1);
    expect(shown).toEqual(["poi:arrival:1:first:0"]);
    expect(talk.showing).toBeNull();
    run(talk, 0.15);
    expect(text(talk)).toBe("second lore.");
  });

  it("orders waiting conversations by priority, interrupting none", () => {
    const talk = director(1, CONVERSATIONS, heardInOne);
    lore(talk, "station");
    run(talk, 0.05);
    expect(text(talk)).toBe("station lore.");
    // Penny, actionable guidance and a drone warning arrive while lore shows.
    const busy = { dronesNear: true, inDanger: true, pennyPoints: ["cache"] };
    run(talk, 0.05, busy);
    oreCue(talk);
    run(talk, 1, busy);
    expect(text(talk)).toBe("station lore.");
    tap(talk);
    expect(run(talk, gapSeconds + 0.05, busy)).toEqual(["warning:drones:0"]);
    tap(talk);
    expect(run(talk, gapSeconds + 0.05, busy)).toEqual(["guidance:shieldOre:0"]);
    tap(talk);
    expect(run(talk, gapSeconds + 0.05, busy)).toEqual(["penny:1:cache:0"]);
  });

  it("keeps counting under a refusal notice, which shows at once", () => {
    const talk = director();
    lore(talk, "first");
    run(talk, 0.05);
    tap(talk);
    lore(talk, "second");
    for (let i = 0; i < 100; i++) {
      talk.step(0.05, "refusal", calm);
    }
    expect(talk.showing).toBeNull();
    expect(run(talk, gapSeconds - 5 - 0.1)).toEqual([]);
    run(talk, 0.1);
    expect(text(talk)).toBe("second lore.");
  });

  it("shows story and quest dialogue at once without restarting the gap", () => {
    const talk = director(1, CONVERSATIONS, heardInOne);
    lore(talk, "first");
    run(talk, 0.05);
    tap(talk);
    lore(talk, "second");
    // A story beat, a quest moment that Ada's tow brings and an answer to her Use press.
    talk.chapterCue(astra("A story beat."));
    run(talk, 0.05);
    expect(text(talk)).toBe("A story beat.");
    tap(talk);
    run(talk, 0.05, { jobMoments: ["towAttached"] });
    expect(key(talk)).toBe("job:towAttached:0");
    tap(talk);
    talk.useAnswer(astra("Nothing to use here."));
    expect(text(talk)).toBe("Nothing to use here.");
    tap(talk);
    // The gap still runs from the end of the first lore line.
    expect(run(talk, gapSeconds - 0.1 - 0.1)).toEqual([]);
    run(talk, 0.1);
    expect(text(talk)).toBe("second lore.");
  });

  it("sets a gap-paced line aside for immediate dialogue, which it then follows at once", () => {
    const talk = director();
    lore(talk, "first", "A long line of station lore to read.");
    run(talk, 1);
    talk.chapterCue(astra("A story beat."));
    run(talk, 0.05);
    expect(text(talk)).toBe("A story beat.");
    tap(talk);
    run(talk, 0.05);
    expect(text(talk)).toBe("A long line of station lore to read.");
    expect(talk.showing!.elapsed).toBeCloseTo(1, 6);
  });

  it("resumes a set-aside line ahead of a higher-priority one that waited meanwhile", () => {
    const talk = director();
    lore(talk, "first", "A long line of station lore to read.");
    run(talk, 1);
    talk.chapterCue(astra("A story beat."));
    run(talk, 0.05);
    oreCue(talk);
    tap(talk);
    run(talk, 0.05);
    expect(text(talk)).toBe("A long line of station lore to read.");
  });

  /** A Use answer showing a second, set aside by a story beat that is then tapped away. */
  function answerUnderStoryBeat(relevant: () => boolean) {
    const talk = director();
    // A Use answer ranks as a game-state notice; a story beat ranks as a warning.
    talk.useAnswer(astra("Nothing to use here, but a long answer."), relevant);
    run(talk, 1);
    talk.chapterCue(astra("A story beat."));
    run(talk, 0.05);
    expect(text(talk)).toBe("A story beat.");
    return talk;
  }

  it("sets an exempt line aside for a higher exempt one, then resumes it where it was", () => {
    const talk = answerUnderStoryBeat(() => true);
    tap(talk);
    run(talk, 0.05);
    expect(text(talk)).toBe("Nothing to use here, but a long answer.");
    // The answer showed at once, then ran through the step that brought the story beat.
    expect(talk.showing!.elapsed).toBeCloseTo(1.05, 6);
  });

  it("drops a set-aside exempt line that is no longer relevant", () => {
    let relevant = true;
    const talk = answerUnderStoryBeat(() => relevant);
    relevant = false;
    tap(talk);
    run(talk, 0.05);
    expect(talk.showing).toBeNull();
  });
});

describe("repeat memory", () => {
  it("replays a pool's key only past both the repeat distance and the repeat time", () => {
    const talk = director(1, CONVERSATIONS, heardInOne);
    const mapped = (id: string, position: Vec = calm.position) =>
      run(talk, 0.05, { newlyMapped: [id], position });
    // Two different places share the mapped-reaction pool's key.
    expect(mapped("first")).toEqual(["reaction:mapped:0"]);
    tap(talk);
    run(talk, gapSeconds);
    expect(mapped("near")).toEqual([]);
    expect(mapped("far too soon", far)).toEqual([]);
    run(talk, repeatSeconds);
    expect(mapped("near later")).toEqual([]);
    expect(mapped("far later", far)).toEqual(["reaction:mapped:0"]);
    expect(talk.showing?.conversation.id).toBe("reaction:mapped:2");
  });

  it("measures the repeat distance in a straight line across the world's wrap", () => {
    const talk = director();
    const side = 4 * repeatDistance;
    const world = { worldSide: side };
    oreCue(talk);
    expect(run(talk, 0.05, { position: { x: 100, y: 0 }, world })).toEqual([
      "guidance:shieldOre:0",
    ]);
    tap(talk);
    run(talk, repeatSeconds, { world });
    // Across the seam, one unit short of the repeat distance; then the full distance.
    const across = { x: side + 100 - repeatDistance + 1, y: 0 };
    oreCue(talk);
    expect(run(talk, 0.05, { position: across, world })).toEqual([]);
    oreCue(talk);
    expect(run(talk, 0.05, { position: { x: across.x - 1, y: 0 }, world })).toEqual([
      "guidance:shieldOre:0",
    ]);
  });

  it("drops a waiting repeat once its key plays elsewhere", () => {
    const talk = director(1, CONVERSATIONS, heardInOne);
    lore(talk, "first");
    run(talk, 0.05);
    tap(talk);
    // Returns to two stations wait under the station-return pool's one key; the first spends it.
    const shown = run(talk, 3 * gapSeconds, { stationsNear: ["hub", "outpost"] });
    expect(shown.filter((line) => line.endsWith(":0"))).toEqual(["return:1:hub:0"]);
  });

  it("answers every press, which the memory never holds back", () => {
    const talk = director();
    const answer = astra("Nothing to use here.");
    talk.useAnswer(answer);
    expect(text(talk)).toBe(answer.text);
    tap(talk);
    talk.useAnswer(answer);
    expect(text(talk)).toBe(answer.text);
  });

  it.each([
    ["a launch", (talk: ConversationDirector) => talk.beginFlight(1)],
    ["a quantum jump arrival", (talk: ConversationDirector) => talk.beginFlight(2)],
    [
      "an emergency jump and the next launch",
      (talk: ConversationDirector) => {
        talk.endFlight();
        talk.beginFlight(1);
      },
    ],
  ])("clears the gap and the memory on %s", (_, reset) => {
    const talk = director();
    oreCue(talk);
    run(talk, 0.05);
    tap(talk);
    oreCue(talk);
    expect(run(talk, 1)).toEqual([]);
    reset(talk);
    oreCue(talk);
    expect(run(talk, 0.05)).toEqual(["guidance:shieldOre:0"]);
  });

  it("drops a waiting cue when its condition ends", () => {
    const talk = director();
    lore(talk, "first");
    run(talk, 0.05);
    tap(talk);
    let short = true;
    oreCue(talk, () => short);
    run(talk, gapSeconds / 2);
    expect(talk.pending("guidance:shieldOre")).toBe(true);
    short = false;
    run(talk, 0.05);
    expect(talk.pending("guidance:shieldOre")).toBe(false);
    short = true;
    expect(run(talk, gapSeconds)).toEqual([]);
  });

  it("shows Astra's ore cue once when the ore shortage recurs within seconds", () => {
    const talk = director();
    // Each recharge debit that exhausts its ore starts a new shortage and offers the cue again.
    let shortage = 0;
    const shown: string[] = [];
    for (let second = 0; second < 30; second += 3) {
      shortage += 1;
      const current = shortage;
      oreCue(talk, () => shortage === current);
      shown.push(...run(talk, 3, { position: { x: second * 10, y: 0 } }));
    }
    expect(shown).toEqual(["guidance:shieldOre:0"]);
  });
});

describe("conversation gap in the game", () => {
  /** Galaxy one's first flight past its arrival, with nothing near that speaks first. */
  function flying(): GameModel {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.state.achievements.unlocked.push("newNavigator");
    model.state.seenConversations.push("arrival:1");
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const quiet = (object: SpaceObject) =>
      object.kind !== "enemy" &&
      object.kind !== "station" &&
      object.kind !== "debris" &&
      object.role !== "discovery";
    for (const object of flight.objects.filter((object) => !quiet(object))) {
      flight.world.notables[object.id] = null;
    }
    flight.objects = flight.objects.filter(quiet);
    flight.shots = [];
    flight.dangerFor = 0;
    return model;
  }
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  const fly = (model: GameModel, seconds: number) => {
    for (let left = seconds; left > 1e-9; left -= 0.05) {
      model.step(Math.min(0.05, left), idle);
    }
  };

  it("counts no dialogue or docked time toward the gap", () => {
    const model = flying();
    fly(model, 0.05);
    expect(model.conversation?.key).toBe("lesson:move:0");
    model.dismissConversation();
    // The aim lesson now waits for the gap, which only running flight time counts.
    model.state.dialogue = { choices: [], context: "test", text: "", title: "" };
    fly(model, 2 * gapSeconds);
    model.state.dialogue = null;
    model.state.docked = "hub";
    fly(model, 2 * gapSeconds);
    model.state.docked = null;
    fly(model, gapSeconds - 0.1);
    expect(model.conversation).toBeNull();
    fly(model, 0.15);
    expect(model.conversation?.key).toBe("lesson:aim:0");
  });
});
