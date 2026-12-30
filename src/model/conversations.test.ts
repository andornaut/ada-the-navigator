import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { flightQuipId } from "../data/contextualFlightQuips.ts";
import {
  CONVERSATION_TUNING,
  conversationLineDuration,
  CONVERSATIONS,
  INTERACTION_COPY,
  type InteractionTopic,
  lineDuration,
} from "../data/conversations.ts";
import { type EnemyArchetype, enemyCatalog } from "../data/enemyCatalog.ts";
import { visualNoticeTiming } from "../data/noticeTiming.ts";
import { PHANTOM_COPY, PHANTOM_SURRENDER_CHATTER } from "../data/phantom.ts";
import { radarRanges } from "../data/ranges.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { closeConversation, closeTalk } from "../testing/closeConversation.ts";
import { supportEntropy } from "../testing/launch.ts";
import { topicConversationVisits } from "../testing/topicConversations.ts";
import { createEnemy } from "./ai/index.ts";
import {
  ConversationDirector,
  type ConversationFacts,
  pennyInstance,
  pennyPoints,
  speakerName,
} from "./conversations/flight/index.ts";
import { InteractionConversation, interactionCopy } from "./conversations/interaction/index.ts";
import { GameModel } from "./game/gameModel.ts";
import type { PhantomChatter } from "./phantom/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { collectWeapon } from "./weapons.ts";

const pennyRange = radarRanges(1).places;
const { gapSeconds, pennyIntervalSeconds, quietSeconds } = CONVERSATION_TUNING;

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

// A shuffle that keeps each pool in the copy's order, so the first draw is the first variant.
const inOrder = () => 1 - 1e-9;

/** A director in galaxy whose saved list already holds seen. */
function director(galaxy: GalaxyNumber, seen: string[] = [], done = {}) {
  const heard = [...seen];
  const talk = new ConversationDirector(CONVERSATIONS, heard, inOrder);
  talk.beginFlight(galaxy, done);
  return { heard, talk };
}
/** Steps in slices of at most 0.05 s, as the scene does. */
function run(talk: ConversationDirector, seconds: number, facts: Partial<ConversationFacts> = {}) {
  for (let left = seconds; left > 1e-9; left -= 0.05) {
    talk.step(Math.min(0.05, left), null, { ...calm, ...facts });
    void talk.showing;
  }
}
/** How long the line now showing shows unless tapped: 3 s plus 50 ms a character. */
const lineTime = (talk: ConversationDirector) =>
  conversationLineDuration(talk.showing!.line, false);
/** Whole 0.05 s steps that cover seconds. */
const lineSteps = (seconds: number) => Math.ceil(seconds / 0.05 - 1e-6);
const showing = (talk: ConversationDirector) =>
  talk.showing && `${talk.showing.instance}:${talk.showing.lineIndex}`;
/** Taps through whatever shows, returning each line's instance and index. */
function tapThrough(talk: ConversationDirector): string[] {
  const lines: string[] = [];
  for (let guard = 0; guard < 10 && talk.showing; guard++) {
    lines.push(showing(talk) ?? "");
    talk.advance();
  }
  return lines;
}
const lessonsHeard = ["lesson:move", "lesson:aim", "lesson:stardust", "lesson:dock"];
// Drones pressing Ada, which puts her in danger.
const drones = { dronesNear: true, inDanger: true };
// Galaxy one's quiet pool, heard, so a quiet minute brings no line.
const quietHeard = ["quiet:1:lonely", "quiet:1:tail", "quiet:1:name"];

describe("contextual flight exchanges", () => {
  it.each([false, true])(
    "times both lines and spends one saved pool ID (desktop=%s)",
    (desktopDialogue) => {
      const id = flightQuipId(1);
      const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard]);
      const facts = { desktopDialogue };
      talk.contextualFlightQuip(() => true);
      expect(heard).not.toContain(id);
      run(talk, 0.05, facts);
      expect(talk.showing).toMatchObject({ instance: id, lineIndex: 0 });
      expect(heard.filter((key) => key === id)).toHaveLength(1);
      const first = talk.showing!.line;
      run(talk, conversationLineDuration(first, desktopDialogue) - 0.05, facts);
      expect(talk.showing?.lineIndex).toBe(0);
      run(talk, 0.05, facts);
      expect(talk.showing).toMatchObject({ instance: id, lineIndex: 1 });
      run(talk, conversationLineDuration(talk.showing!.line, desktopDialogue), facts);
      expect(talk.showing).toBeNull();
      const continued = director(1, heard);
      continued.talk.contextualFlightQuip(() => true);
      run(continued.talk, 0.05, facts);
      expect(continued.talk.showing?.instance).not.toBe(id);
    },
  );

  it("lets discovery and a chapter warning win, then drops an unheard stale subject", () => {
    const id = flightQuipId(1);
    const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard]);
    let carrying = true;
    talk.contextualFlightQuip(() => carrying);
    run(talk, 0.05, { pennyPoints: ["new-poi"] });
    expect(talk.showing?.line.text).toBe("Woof! Woof!");
    talk.authoredCue("test:guidance", { speaker: "astra", text: "Quest guidance." });
    run(talk, 0.05);
    expect(talk.showing?.instance).toBe("test:guidance");
    carrying = false;
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    expect(talk.showing).toBeNull();
    expect(heard).not.toContain(id);
  });

  it("waits behind the receipt and guidance, then remembers the independently heard reaction", () => {
    const id = "flight:reaction:sunflowerCharts";
    const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard]);
    let ready = false;
    talk.flightReaction(
      "sunflowerCharts",
      () => true,
      () => ready,
    );
    talk.flightReaction(
      "sunflowerDelivery",
      () => true,
      () => true,
    );
    talk.contextualFlightQuip(() => true);

    talk.step(0.05, "notice", calm);
    expect(talk.showing).toBeNull();
    expect(heard).not.toContain(id);
    talk.authoredCue("test:post-sale", { speaker: "astra", text: "Existing guidance." });
    run(talk, 0.05);
    expect(talk.showing?.instance).toBe("test:post-sale");
    ready = true;
    expect(tapThrough(talk)).toEqual(["test:post-sale:0"]);
    // Immediate guidance leaves the gap alone, so the reaction follows at once.
    run(talk, 0.05);
    expect(talk.showing).toMatchObject({
      instance: id,
      line: { speaker: "penny", text: "Ruff!" },
    });
    ready = false;
    run(talk, 8);
    expect(talk.showing).toBeNull();
    ready = true;
    expect(tapThrough(talk)).toEqual([`${id}:0`, `${id}:1`]);
    expect(heard).toContain(id);
    expect(heard).not.toContain(flightQuipId(1));

    const resumed = director(1, heard);
    resumed.talk.flightReaction(
      "sunflowerCharts",
      () => true,
      () => true,
    );
    run(resumed.talk, 0.05);
    expect(resumed.talk.showing).toBeNull();
  });

  it("drops a waiting reaction when its owning flight stops being current", () => {
    const id = "flight:reaction:rescue";
    const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard]);
    let current = true;
    talk.flightReaction(
      "rescue",
      () => current,
      () => false,
    );
    run(talk, 0.05);
    expect(talk.pending(id)).toBe(true);
    current = false;
    run(talk, 0.05);
    expect(talk.pending(id)).toBe(false);
    expect(heard).not.toContain(id);
  });

  it("lets one-time reactions wait their turn in event order and skips repeatable ones", () => {
    const reaction = (event: string) => `flight:reaction:${event}`;
    const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard, ...quietHeard]);
    let ready = false;
    talk.contextualFlightQuip(() => true);
    run(talk, 0.05);
    expect(talk.showing?.instance).toBe(flightQuipId(1));
    for (const event of ["needleEye", "sunflowerCharts", "whirlpoolReunion"] as const) {
      talk.flightReaction(
        event,
        () => true,
        () => ready,
      );
    }
    talk.flightReaction(
      "needleEye",
      () => true,
      () => true,
    );
    expect(talk.pending(reaction("needleEye"))).toBe(true);
    expect(talk.pending(reaction("whirlpoolReunion"))).toBe(true);
    expect(talk.pending(reaction("sunflowerCharts"))).toBe(false);

    ready = true;
    expect(tapThrough(talk)).toEqual([`${flightQuipId(1)}:0`, `${flightQuipId(1)}:1`]);
    const shown: string[] = [];
    for (let guard = 0; guard < 4; guard++) {
      run(talk, gapSeconds + 0.05);
      shown.push(...tapThrough(talk));
    }
    expect(shown).toEqual([
      `${reaction("needleEye")}:0`,
      `${reaction("needleEye")}:1`,
      `${reaction("whirlpoolReunion")}:0`,
      `${reaction("whirlpoolReunion")}:1`,
    ]);
    expect(heard).not.toContain(reaction("sunflowerCharts"));
    expect(heard.filter((key) => key === reaction("needleEye"))).toHaveLength(1);

    talk.flightReaction(
      "needleEye",
      () => true,
      () => true,
    );
    talk.flightReaction(
      "sunflowerCharts",
      () => true,
      () => true,
    );
    run(talk, 0.05);
    expect(tapThrough(talk)).toEqual([
      `${reaction("sunflowerCharts")}:0`,
      `${reaction("sunflowerCharts")}:1`,
    ]);
  });

  it("keeps a waiting one-time reaction unheard until shown and drops it with its flight", () => {
    const id = "flight:reaction:phantomSettlement";
    const { heard, talk } = director(1, ["arrival:1", ...lessonsHeard, ...quietHeard]);
    let current = true;
    talk.flightReaction(
      "rescue",
      () => true,
      () => false,
    );
    talk.flightReaction(
      "phantomSettlement",
      () => current,
      () => true,
    );
    run(talk, gapSeconds + 0.05);
    expect(talk.pending(id)).toBe(true);
    expect(heard).not.toContain(id);
    const reloaded = director(1, [...heard]);
    run(reloaded.talk, gapSeconds + 0.05);
    expect(reloaded.talk.pending(id)).toBe(false);
    expect(reloaded.heard).not.toContain(id);
    current = false;
    run(talk, 0.05);
    expect(talk.pending(id)).toBe(false);
    expect(heard).not.toContain(id);
  });

  it("drops an interrupted second line if its subject expires", () => {
    const id = flightQuipId(2);
    const { heard, talk } = director(2, ["arrival:2", ...lessonsHeard]);
    let held = true;
    talk.contextualFlightQuip(() => held);
    run(talk, 0.05);
    expect(talk.showing?.instance).toBe(id);
    talk.advance();
    talk.authoredCue("test:warning", { speaker: "astra", text: "Warning." });
    run(talk, 0.05);
    expect(talk.showing?.instance).toBe("test:warning");
    held = false;
    talk.advance();
    run(talk, gapSeconds + 0.05);
    expect(talk.showing).toBeNull();
    expect(heard.filter((key) => key === id)).toHaveLength(1);
  });
});

describe("Phantom flight chatter", () => {
  it("resumes only Archie's pending surrender reply after Ada's displayed line", () => {
    const pending: PhantomChatter[] = [...PHANTOM_SURRENDER_CHATTER];
    const initial = director(6, [], { move: true });
    initial.talk.queuePhantomChatter(pending);
    initial.talk.step(0.01, "refusal", calm);
    expect(initial.talk.showing).toBeNull();
    expect(pending).toEqual(PHANTOM_SURRENDER_CHATTER);
    initial.talk.step(0.01, null, calm);
    expect(initial.talk.showing?.line).toMatchObject({
      speaker: "ada",
      text: "Archie, stop. It's over.",
    });
    expect(pending).toEqual(["flagshipSurrender"]);

    const continued = director(6, initial.heard, { move: true });
    const restored = structuredClone(pending);
    continued.talk.queuePhantomChatter(restored);
    continued.talk.queuePhantomChatter(restored);
    continued.talk.step(0.01, null, calm);
    expect(continued.talk.showing?.line).toMatchObject({
      speaker: "archie",
      text: "It can't be over. Without Astra, I'm lost.",
    });
    expect(restored).toEqual([]);
    closeTalk(continued.talk);
    continued.talk.queuePhantomChatter(restored);
    continued.talk.step(0.01, null, calm);
    expect(continued.talk.pending("chapter:phantom:flagshipSurrender")).toBe(false);
  });

  it("ignores saved mount-loss and disable cues while still presenting surrendered Archie", () => {
    const pending: PhantomChatter[] = [
      "flagshipHardpoint",
      "flagshipDisabled",
      "flagshipSurrender",
    ];
    const { heard, talk } = director(6);
    talk.queuePhantomChatter(structuredClone(pending));
    talk.step(0.01, null, calm);
    expect(talk.showing?.instance).toBe("chapter:phantom:flagshipSurrender");
    talk.advance();
    expect(talk.pending("chapter:phantom:flagshipHardpoint")).toBe(false);
    expect(talk.pending("chapter:phantom:flagshipDisabled")).toBe(false);
    expect(heard).not.toContain("chapter:phantom:flagshipHardpoint");
    expect(heard).not.toContain("chapter:phantom:flagshipDisabled");
  });

  it.each(["battleAllies", "battleAlone"] as const)(
    "keeps %s before the attack and surrender warnings",
    (approach) => {
      const pending: PhantomChatter[] = [approach, "flagshipAttack", ...PHANTOM_SURRENDER_CHATTER];
      const { talk } = director(6);
      for (const cue of [...pending]) {
        talk.queuePhantomChatter(pending);
        talk.step(0.01, null, calm);
        expect(talk.showing?.conversation).toMatchObject({
          id: `chapter:phantom:${cue}`,
          priority: "warning",
          repeat: PHANTOM_SURRENDER_CHATTER.some((key) => key === cue) ? "never" : "flight",
        });
        expect(pending).not.toContain(cue);
        if (cue === approach || cue === "flagshipAttack") {
          talk.advance();
          expect(talk.showing?.lineIndex).toBe(1);
        }
        closeTalk(talk);
      }
      expect(pending).toEqual([]);
    },
  );

  it.each(["battleAllies", "battleAlone"] as const)(
    "interrupts %s for a low shield, resumes it, and then lets the flagship attack speak",
    (approach) => {
      const { talk } = director(6);
      const low = { inDanger: true, shieldFraction: 0.2 };
      const id = `chapter:phantom:${approach}`;
      talk.queuePhantomChatter([approach]);
      run(talk, 0.05);
      talk.advance();
      run(talk, 1);
      const { elapsed } = talk.showing!;
      run(talk, 0.05, low);
      expect(showing(talk)).toBe("warning:shieldLow:0");
      talk.queuePhantomChatter(["flagshipAttack"]);
      run(talk, 0.05, low);
      expect(showing(talk)).toBe("warning:shieldLow:0");
      closeTalk(talk);
      run(talk, 0.05, low);
      expect(showing(talk)).toBe(`${id}:1`);
      expect(talk.showing!.elapsed).toBeCloseTo(elapsed + 0.05);
      for (const next of [`${id}:2`, `${id}:3`]) {
        talk.advance();
        expect(showing(talk)).toBe(next);
      }
      talk.advance();
      run(talk, 0.05, low);
      expect(showing(talk)).toBe("chapter:phantom:flagshipAttack:0");
    },
  );

  it("finishes a low-shield warning that shows as the finale's chatter arrives", () => {
    const { talk } = director(6);
    const low = { inDanger: true, shieldFraction: 0.2 };
    run(talk, 0.1, low);
    talk.queuePhantomChatter(["battleAlone"]);
    run(talk, 0.1, low);
    expect(showing(talk)).toBe("warning:shieldLow:0");
    closeTalk(talk);
    run(talk, 0.05, low);
    expect(showing(talk)).toBe("chapter:phantom:battleAlone:0");
  });

  it("keeps a drone warning waiting under the finale's chatter", () => {
    const { talk } = director(6, ["archie:6"]);
    talk.queuePhantomChatter(["battleAlone"]);
    run(talk, 1, { dronesNear: true, inDanger: true });
    expect(showing(talk)).toBe("chapter:phantom:battleAlone:0");
  });

  it.each(["battleAllies", "battleAlone"] as const)(
    "ends every line of %s before an early flagship attack speaks",
    (approach) => {
      const { talk } = director(6);
      const heard: string[] = [];
      talk.queuePhantomChatter([approach]);
      for (let step = 0; step < lineSteps(30); step++) {
        if (step === lineSteps(2)) {
          talk.queuePhantomChatter(["flagshipAttack"]);
        }
        run(talk, 0.05);
        const text = talk.showing?.line.text;
        if (text && heard.at(-1) !== text) {
          heard.push(text);
        }
      }
      expect(heard.slice(0, 5)).toEqual(
        [...PHANTOM_COPY[approach]!.lines, PHANTOM_COPY.flagshipAttack!.lines[0]!].map(
          ({ text }) => text,
        ),
      );
    },
  );
});

describe("conversation schedule", () => {
  it("starts chapter arrival ahead of interrupted lore after a refusal, a warning, and a scan", () => {
    const heard: string[] = [];
    const talk = new ConversationDirector([], heard, inOrder);
    talk.beginFlight(5);
    const line = { speaker: "astra", text: "Ordinary station lore." } as const;
    talk.poiArrival("station", line, {});
    run(talk, 0.05);
    expect(talk.showing?.line).toEqual(line);

    const site = { id: "guide", name: "Guide Light", symbol: "beacon" } as const;
    talk.scanOutcome({
      completions: [],
      galaxy: 5,
      source: "scan",
      target: site,
      targetId: site.id,
    });
    run(talk, 0.1);
    const receipt = talk.showing;
    expect(receipt?.line.text).toBe("Scan complete: Guide Light.");
    const onceId = "chapter:andromeda:arrival:approach";
    const arrival = { speaker: "settler", text: "Wick's arrival guidance." } as const;
    talk.poiArrival("station", arrival, { chapterArrival: true, onceId });
    talk.encounterCue("courier", { speaker: "astra", text: "Fighters ahead." }, () => true);

    talk.step(0.05, "refusal", calm);
    expect(talk.showsOver("refusal")).toBe(false);
    expect(talk.showing?.elapsed).toBe(receipt?.elapsed);
    expect(heard).not.toContain(onceId);
    run(talk, 0.05);
    expect(talk.showing?.line.text).toBe("Fighters ahead.");
    expect(talk.warningShowing).toBe(true);
    expect(heard).not.toContain(onceId);
    closeTalk(talk);
    run(talk, 0.05);
    expect(talk.showing).toMatchObject({ elapsed: receipt!.elapsed + 0.05, line: receipt!.line });

    closeTalk(talk);
    run(talk, 0.05);
    expect(talk.showing?.line).toEqual(arrival);
    expect(talk.warningShowing).toBe(false);
    expect(heard.filter((id) => id === onceId)).toHaveLength(1);
    closeTalk(talk);
    run(talk, 0.05);
    expect(talk.showing?.line).toEqual(line);
  });

  it("suspends an achievement for a warning and resumes its shared reading time", () => {
    const talk = new ConversationDirector([], [], inOrder);
    const finished = vi.fn();
    const text = "You charted every landmark in this galaxy.";
    talk.beginFlight(1);
    talk.achievementCue("achievement:cartographer", "Cartographer", text, finished);
    run(talk, 0.05, { achievementCovered: true });
    expect(talk.showing).toBeNull();
    run(talk, 0.55);
    expect(talk.showing).toMatchObject({ achievement: true, line: { text } });
    expect(talk.showing!.elapsed).toBeCloseTo(0.5);
    talk.encounterCue("warning", { speaker: "astra", text: "Fighters ahead." }, () => true);
    run(talk, 0.05);
    expect(talk.warningShowing).toBe(true);
    expect(talk.achievementName).toBeUndefined();
    expect(finished).not.toHaveBeenCalled();
    closeTalk(talk);
    run(talk, 0.05);
    expect(talk.showing).toMatchObject({ achievement: true, line: { text } });
    expect(talk.showing!.elapsed).toBeCloseTo(0.5);
    run(talk, lineDuration(text) - 0.55);
    expect(talk.achievementName).toBe("Cartographer");
    run(talk, 0.05);
    expect(talk.achievementName).toBeUndefined();
    expect(finished).toHaveBeenCalledOnce();
  });

  it.each([8, 100])("times an ordinary or notice-priority line with %s characters", (length) => {
    const line = { speaker: "astra", text: "x".repeat(length) } as const;
    for (const notice of [false, true]) {
      const talk = new ConversationDirector([], [], inOrder);
      talk.beginFlight(1);
      if (notice) {
        talk.useAnswer(line);
      } else {
        talk.poiArrival("station", line, {});
        run(talk, 0.05);
      }
      expect(talk.showing?.line).toEqual(line);
      run(talk, 3 + length / 20 - 0.05);
      expect(talk.showing?.line).toEqual(line);
      run(talk, 0.05);
      expect(talk.showing).toBeNull();
    }
  });

  it.each([false, true])(
    "times the first lesson from its displayed wording (desktop %s)",
    (desktop) => {
      const { talk } = director(1);
      const facts = { desktopDialogue: desktop };
      run(talk, 0.05, facts);
      expect(showing(talk)).toBe("lesson:move:0");
      const wording = desktop ? "Move with WASD or the arrow keys." : "Fly with the left stick.";
      run(talk, 3 + wording.length / 20 - 0.05, facts);
      expect(showing(talk)).toBe("lesson:move:0");
      run(talk, 0.05, facts);
      expect(showing(talk)).not.toBe("lesson:move:0");
    },
  );

  it("dwells and fades a one-line discovery within the same reading time", () => {
    const mapped = CONVERSATIONS.find(({ trigger }) => trigger.kind === "mapped")!;
    const single = { ...mapped, lines: [{ speaker: "astra", text: "x".repeat(40) } as const] };
    const talk = new ConversationDirector([single], [], inOrder);
    talk.beginFlight(1);
    run(talk, 0.05, { newlyMapped: ["test:charted"] });
    expect(talk.showing?.discoveryFadeEnd).toBe(5);
    run(talk, 4.95);
    expect(talk.showing?.elapsed).toBeCloseTo(4.95, 8);
    run(talk, 0.05);
    expect(talk.showing).toBeNull();
  });
  it("shows each line for its time or until tapped, and the last tap closes", () => {
    const { talk } = director(1, lessonsHeard);
    run(talk, 0.05);
    expect(showing(talk)).toBe("arrival:1:0");
    run(talk, lineTime(talk) - 0.1);
    expect(showing(talk)).toBe("arrival:1:0");
    run(talk, 0.1);
    expect(showing(talk)).toBe("arrival:1:1");
    talk.advance();
    expect(talk.showing).toBeNull();
  });

  it("shows one at a time and waits out the gap before the next one", () => {
    const { talk } = director(1, lessonsHeard);
    run(talk, 0.05, { capitalInSight: true });
    expect(tapThrough(talk)).toEqual(["arrival:1:0", "arrival:1:1"]);
    // The capital stays in sight, so its reaction still holds when the gap ends.
    run(talk, gapSeconds - 0.1, { capitalInSight: true });
    expect(talk.showing).toBeNull();
    run(talk, 0.15, { capitalInSight: true });
    expect(showing(talk)).toBe("reaction:capital:0");
  });

  it("keeps legacy disabled heavies from playing the retired reaction", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 0.05, { heavyDisabled: true });
    expect(talk.showing).toBeNull();
    run(talk, gapSeconds + 1, { heavyDisabled: true });
    expect(talk.showing).toBeNull();
  });

  it("warns of a blocking guard with one line of its pool, under one repeat key", () => {
    const pool = CONVERSATIONS.filter(({ trigger }) => trigger.kind === "guard");
    expect(pool.map(({ id }) => id)).toEqual([
      "warning:guard:1",
      "warning:guard:2",
      "warning:guard:3",
    ]);
    expect(pool.map(({ lines }) => lines[0]!.text)).toEqual([
      "Something's guarding this place. Here it comes!",
      "We can't visit yet. A guard ship is watching.",
      "A guard is blocking the way in. We’ll have to take it out first.",
    ]);
    pool.forEach(({ id }, index) => {
      const { talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
      run(talk, 0.05, { guardCues: [{ destination: "quest", pick: (index + 0.5) / 3 }] });
      expect(talk.showing?.conversation.id).toBe(id);
      expect(talk.showing?.instance).toBe("guard:1:quest");
      tapThrough(talk);
      // The same destination's cue does not play again this flight; another destination's waits
      // for the repeat distance and time that the guard lines share.
      run(talk, CONVERSATION_TUNING.gapSeconds, { guardCues: [{ destination: "quest", pick: 0 }] });
      expect(talk.showing).toBeNull();
      run(talk, 0.05, { guardCues: [{ destination: "growers", pick: 0 }] });
      expect(talk.showing).toBeNull();
      run(talk, CONVERSATION_TUNING.repeatSeconds);
      run(talk, 0.05, {
        guardCues: [{ destination: "growers", pick: 0 }],
        position: { x: CONVERSATION_TUNING.repeatDistance, y: 0 },
      });
      expect(talk.showing?.instance).toBe("guard:1:growers");
    });
  });

  it("orders waiting conversations lesson, Penny, lore", () => {
    const { talk } = director(1, ["lesson:move", "lesson:aim", "lesson:dock", "arrival:1"]);
    run(talk, 0.05, {
      newlyMapped: ["growers"],
      pennyPoints: ["cache"],
      stardustInSight: true,
    });
    expect(showing(talk)).toBe("lesson:stardust:0");
    tapThrough(talk);
    run(talk, gapSeconds + 0.05, { pennyPoints: ["cache"] });
    expect(showing(talk)).toBe(`${pennyInstance(1, "cache")}:0`);
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    expect(talk.showing?.conversation.priority).toBe("lore");
  });

  it("lets no gap-paced conversation interrupt another, whatever its priority", () => {
    const { talk } = director(1, ["lesson:move", "lesson:aim", "lesson:dock", "arrival:1"]);
    run(talk, 0.05, { pennyPoints: ["cache"] });
    expect(showing(talk)).toBe("penny:1:cache:0");
    run(talk, 0.05, { pennyPoints: ["cache"], stardustInSight: true });
    expect(showing(talk)).toBe("penny:1:cache:0");
    tapThrough(talk);
    run(talk, gapSeconds - 0.1, { stardustInSight: true });
    expect(talk.showing).toBeNull();
    run(talk, 0.15, { stardustInSight: true });
    expect(showing(talk)).toBe("lesson:stardust:0");
  });

  it("drops a set-aside conversation that is no longer relevant", () => {
    const { talk } = director(1, ["lesson:move", "lesson:aim", "lesson:dock", "arrival:1"]);
    run(talk, 0.05, { pennyPoints: ["cache"] });
    talk.chapterCue({ speaker: "astra", text: "A story beat." });
    run(talk, 0.05, { pennyPoints: ["cache"] });
    expect(talk.showing?.line.text).toBe("A story beat.");
    tapThrough(talk);
    // The cache was found meanwhile, so Penny's sense has nothing left to point at.
    run(talk, gapSeconds - 1);
    expect(talk.showing).toBeNull();
  });

  it("holds warnings to the gap like every gap-paced line", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 0.05, { capitalInSight: true });
    expect(showing(talk)).toBe("reaction:capital:0");
    run(talk, 0.05, drones);
    expect(showing(talk)).toBe("reaction:capital:0");
    tapThrough(talk);
    run(talk, gapSeconds - 0.1, drones);
    expect(talk.showing).toBeNull();
    run(talk, 0.15, drones);
    expect(showing(talk)).toBe("warning:drones:0");
    tapThrough(talk);
    const lowShield = { inDanger: true, shieldFraction: 0.2 };
    run(talk, gapSeconds - 0.1, lowShield);
    expect(talk.showing).toBeNull();
    run(talk, 0.15, lowShield);
    expect(showing(talk)).toBe("warning:shieldLow:0");
  });

  it("holds a lower line under a notice, then resumes it where it was", () => {
    const { talk } = director(1, lessonsHeard);
    run(talk, 0.05, { capitalInSight: true });
    run(talk, lineTime(talk) - 0.55, { capitalInSight: true });
    expect(showing(talk)).toBe("arrival:1:0");
    for (let i = 0; i < 400; i++) {
      talk.step(0.05, "notice", calm);
    }
    expect(showing(talk)).toBe("arrival:1:0");
    run(talk, 0.4);
    expect(showing(talk)).toBe("arrival:1:0");
    run(talk, 0.15);
    expect(showing(talk)).toBe("arrival:1:1");
  });

  it("never holds a warning behind a notice", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 0.05, { inDanger: true });
    tapThrough(talk);
    talk.step(0.05, "notice", { ...calm, inDanger: true, shieldFraction: 0.2 });
    expect(showing(talk)).toBe("warning:shieldLow:0");
    expect(talk.warningShowing).toBe(true);
    // A warning showing over a notice keeps its own time, line by line.
    const step = () => talk.step(0.05, "notice", { ...calm, inDanger: true, shieldFraction: 0.2 });
    for (let i = 0, steps = lineSteps(lineTime(talk)); i < steps; i++) {
      step();
    }
    expect(showing(talk)).toBe("warning:shieldLow:1");
    for (let i = 0, steps = lineSteps(lineTime(talk)); i < steps; i++) {
      step();
    }
    expect(talk.showing).toBeNull();
  });
});

describe("conversation triggers", () => {
  it("teach moving at the first flight's start, then aiming", () => {
    const { talk } = director(1);
    run(talk, 0.05);
    expect(showing(talk)).toBe("lesson:move:0");
    expect(talk.showing?.line).toEqual({
      desktop: "Move with WASD or the arrow keys.",
      speaker: "astra",
      text: "Fly with the {move}.",
    });
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    expect(showing(talk)).toBe("lesson:aim:0");
  });

  it("skip a lesson already done, marking it heard", () => {
    const { heard, talk } = director(1);
    run(talk, 0.1, { aimed: true, moved: true });
    expect(heard).toEqual(expect.arrayContaining(["lesson:move", "lesson:aim"]));
    expect(showing(talk)).toBe("arrival:1:0");
  });

  it("teach Stardust on sighting it, unless Ada has collected some before", () => {
    const fresh = director(1, ["lesson:move", "lesson:aim", "arrival:1"]);
    run(fresh.talk, 0.05, { stardustInSight: true });
    expect(showing(fresh.talk)).toBe("lesson:stardust:0");
    const collected = director(1, ["lesson:move", "lesson:aim", "arrival:1"], { stardust: true });
    run(collected.talk, 0.05, { stardustInSight: true });
    expect(collected.talk.showing).toBeNull();
    expect(collected.heard).toContain("lesson:stardust");
  });

  it("teach docking on a new station, unless Ada has docked first", () => {
    const seen = ["lesson:move", "lesson:aim", "arrival:1"];
    const fresh = director(1, seen);
    run(fresh.talk, 0.05, { newStation: true });
    expect(showing(fresh.talk)).toBe("lesson:dock:0");
    const docked = director(1, seen);
    run(docked.talk, 0.05, { docked: true, newStation: true });
    // The new station's own reaction plays instead.
    expect(showing(docked.talk)).toBe("reaction:station:0");
    expect(docked.heard).toContain("lesson:dock");
  });

  it("greet a first arrival in a galaxy with lines, and only once", () => {
    const { heard, talk } = director(1, lessonsHeard);
    run(talk, 0.05);
    expect(showing(talk)).toBe("arrival:1:0");
    tapThrough(talk);
    talk.beginFlight(1);
    run(talk, 0.05);
    expect(talk.showing).toBeNull();
    expect(heard).toContain("arrival:1");
  });

  it("meet each alien group, then react to the new place", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 0.05, { newlyMapped: ["workshop"] });
    const lines = [tapThrough(talk)];
    run(talk, gapSeconds + 0.05);
    lines.push(tapThrough(talk));
    expect(lines.flat().map((line) => line.replace(/:\d+$/u, ""))).toEqual([
      "meeting:1:workshop",
      "meeting:1:workshop",
      "poi:1:storyPlace:workshop",
    ]);
    run(talk, gapSeconds + 0.05, { newStation: true, newlyMapped: ["growers"] });
    expect(showing(talk)).toBe("meeting:1:growers:0");
  });

  it("queues every confirmed authored site in order, coalescing only duplicates", () => {
    const talk = new ConversationDirector([], [], inOrder);
    talk.beginFlight(1);
    run(talk, 0.05, { newlyMapped: ["growers", "salvagers", "growers"] });
    expect(tapThrough(talk)).toEqual(["poi:1:storyPlace:growers:0"]);
    run(talk, gapSeconds + 0.05);
    expect(tapThrough(talk)).toEqual(["poi:1:storyPlace:salvagers:0"]);
    run(talk, gapSeconds + 0.05);
    expect(talk.showing).toBeNull();
  });

  it("keeps distinct procedural story IDs that share a copy pool", () => {
    const talk = new ConversationDirector([], [], inOrder);
    talk.beginFlight(5);
    const first = "settlement:0,1";
    const second = "settlement:0,2";
    const mappedStoryRoles = new Map([
      [first, "settlement"],
      [second, "settlement"],
    ]);
    run(talk, 0.05, { mappedStoryRoles, newlyMapped: [first, second, first] });
    expect(tapThrough(talk)).toEqual([`poi:5:storyPlace:settlement:${first}:0`]);
    run(talk, gapSeconds + 0.05);
    expect(tapThrough(talk)).toEqual([`poi:5:storyPlace:settlement:${second}:0`]);
    run(talk, gapSeconds + 0.05);
    expect(talk.showing).toBeNull();
  });

  it("react to a capital ship and a frigate once each flight", () => {
    const { heard, talk } = director(1, [...lessonsHeard, "arrival:1"]);
    const facts = {
      capitalInSight: true,
      frigatesInSight: [{ id: "frigate", live: () => true }],
    };
    run(talk, 0.05, facts);
    expect(tapThrough(talk)).toEqual(["reaction:frigate:0", "reaction:frigate:1"]);
    run(talk, gapSeconds + 0.05, facts);
    expect(tapThrough(talk)).toEqual(["reaction:capital:0", "reaction:capital:1"]);
    run(talk, gapSeconds + 1, facts);
    expect(talk.showing).toBeNull();
    expect(heard).not.toContain("reaction:capital");
    talk.beginFlight(1);
    run(talk, 0.05, { capitalInSight: true });
    expect(showing(talk)).toBe("reaction:capital:0");
  });

  it("withdraws a frigate reaction when its actor is gone even with another frigate in sight", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    let live = true;
    run(talk, 0.05, { frigatesInSight: [{ id: "first", live: () => live }] });
    expect(showing(talk)).toBe("reaction:frigate:0");

    live = false;
    run(talk, 0.05, { frigatesInSight: [{ id: "second", live: () => true }] });
    expect(showing(talk)).toBeNull();
    run(talk, gapSeconds + 0.05, { frigatesInSight: [{ id: "second", live: () => true }] });
    expect(showing(talk)).toBeNull();
  });

  it("warn of a low shield once per fight, at a quarter or less, past the repeat memory", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
    run(talk, 0.05, { inDanger: true });
    tapThrough(talk);
    run(talk, 0.5, { inDanger: true, shieldFraction: 0.26 });
    expect(talk.showing).toBeNull();
    run(talk, 0.05, { inDanger: true, shieldFraction: 0.25 });
    expect(showing(talk)).toBe("warning:shieldLow:0");
    // One warning: Astra's line, then Penny's whimper with her upset frame.
    expect(talk.showing?.line).toEqual({ speaker: "astra", text: "Shield low!" });
    talk.advance();
    expect(showing(talk)).toBe("warning:shieldLow:1");
    expect(talk.showing?.line).toEqual({ mood: "upset", speaker: "penny", text: "Whimper..." });
    expect(talk.warningShowing).toBe(true);
    tapThrough(talk);
    const low = { inDanger: true, shieldFraction: 0.1 };
    run(talk, 1, low);
    expect(talk.showing).toBeNull();
    // A new fight in the same place soon after stays quiet; one far away and later warns.
    run(talk, 0.05);
    run(talk, gapSeconds, low);
    expect(talk.showing).toBeNull();
    run(talk, CONVERSATION_TUNING.repeatSeconds);
    const far = { x: CONVERSATION_TUNING.repeatDistance, y: 0 };
    run(talk, 0.05, { ...low, position: far });
    expect(showing(talk)).toBe("warning:shieldLow:0");
  });

  it("call out drones once per flight", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 0.05, drones);
    expect(showing(talk)).toBe("warning:drones:0");
    tapThrough(talk);
    run(talk, 0.05);
    run(talk, 0.05, drones);
    expect(talk.showing).toBeNull();
    talk.beginFlight(1);
    run(talk, 0.05, drones);
    expect(showing(talk)).toBe("warning:drones:0");
  });

  it("call out drones only once they are near, never for danger from debris or hazards alone", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, 2, { inDanger: true });
    expect(talk.showing).toBeNull();
    // Drones arriving later in the same danger are called out then.
    run(talk, 0.05, drones);
    expect(showing(talk)).toBe("warning:drones:0");
  });

  it("broadcast Archie once per built galaxy, the line after the holodisks Ada holds", () => {
    // Holding none, no broadcast plays: the drones' own warning does.
    const sunflower = director(1, [...lessonsHeard, "arrival:1"]);
    run(sunflower.talk, 0.05, drones);
    expect(showing(sunflower.talk)).toBe("warning:drones:0");
    for (const [galaxy, holodisks, line] of [
      [3, 1, "archie:held:1"],
      [2, 2, "archie:held:2"],
      [4, 2, "archie:held:2"],
      [5, 3, "archie:held:3"],
    ] as const) {
      const { heard, talk } = director(galaxy, [...lessonsHeard, `arrival:${galaxy}`]);
      run(talk, 0.05, { ...drones, holodisks });
      expect(talk.showing?.conversation.id).toBe(line);
      expect(tapThrough(talk)).toEqual([`archie:${galaxy}:0`, `archie:${galaxy}:1`]);
      expect(heard).toContain(`archie:${galaxy}`);
      // Once per galaxy: later engagements there call out the drones, after the gap.
      run(talk, gapSeconds);
      run(talk, 0.05, { ...drones, holodisks: holodisks + 1 });
      expect(showing(talk)).toBe("warning:drones:0");
    }
  });

  it("plays the sixth broadcast, which names Phantom, nowhere else at five holodisks held", () => {
    for (const galaxy of [1, 2, 3] as const) {
      const { heard, talk } = director(galaxy, [...lessonsHeard, `arrival:${galaxy}`]);
      run(talk, 0.05, { ...drones, holodisks: 5 });
      expect(showing(talk)).toBe("warning:drones:0");
      expect(heard).not.toContain(`archie:${galaxy}`);
    }
  });

  it("draw an unseen lore line from the galaxy's pool after a quiet minute", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    run(talk, quietSeconds - 1);
    run(talk, 0.05, { inDanger: true });
    tapThrough(talk);
    run(talk, quietSeconds - 0.5);
    expect(talk.showing).toBeNull();
    run(talk, 0.6);
    expect(showing(talk)).toBe("quiet:1:lonely:0");
    tapThrough(talk);
    run(talk, quietSeconds + 0.05);
    expect(showing(talk)).toBe("quiet:1:tail:0");
  });

  it("greets Whirlpool with Astra's arrival lines, then draws from its quiet pool", () => {
    const galaxy = 3;
    const quiet = ["quiet:3:maps:0", "quiet:3:rock:0"];
    const { talk } = director(galaxy, [...lessonsHeard, `archie:${galaxy}`]);
    run(talk, 0.05);
    expect(tapThrough(talk)).toEqual([`arrival:${galaxy}:0`, `arrival:${galaxy}:1`]);
    const drawn: string[] = [];
    for (let line = 0; line < quiet.length; line++) {
      for (let step = 0; step < 4000 && !talk.showing; step++) {
        run(talk, 0.05);
      }
      drawn.push(showing(talk) ?? "");
      tapThrough(talk);
    }
    expect(drawn).toEqual(quiet);
  });

  it("keep each galaxy's quiet lines to its own pool", () => {
    const { talk } = director(2, [...lessonsHeard, "arrival:2", "quiet:2:notice", "quiet:2:whole"]);
    run(talk, 3 * (quietSeconds + gapSeconds));
    expect(talk.showing).toBeNull();
  });

  it.each(["timed", "advanced"] as const)(
    "keeps Penny's visible bark and drops its stale %s answer for the exact point",
    (advance) => {
      const { heard, talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
      run(talk, 0.05, { pennyPoints: ["a"] });
      const barkTime = lineTime(talk);
      run(talk, 0.05, { pennyPoints: ["b"] });
      expect(showing(talk)).toBe("penny:1:a:0");
      if (advance === "timed") {
        run(talk, barkTime, { pennyPoints: ["b"] });
      } else {
        talk.advance();
      }
      expect(talk.showing).toBeNull();
      expect(heard).toContain("penny:1:a");
      expect(talk.heardPennyPoint("a")).toBe(true);
      run(talk, gapSeconds + 0.05, { pennyPoints: ["a", "b"] });
      expect(talk.showing).toBeNull();
      expect(heard).not.toContain("penny:1:b");
      expect(talk.takeSensed()).toEqual(["penny:1:a"]);
    },
  );

  it("does not expose a pending Penny answer if the target leaves before the next display", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1"]);
    let near = true;
    run(talk, 0.05, { pennyPoints: ["a"], pennyTargetInRange: () => near });
    talk.advance();
    near = false;
    expect(talk.showing).toBeNull();
  });

  it("let Penny sense each point of interest once, while it is still near", () => {
    const { heard, talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
    run(talk, 0.05, { pennyPoints: ["a"] });
    run(talk, lineTime(talk), { pennyPoints: ["a"] });
    expect(showing(talk)).toBe("penny:1:a:1");
    run(talk, 0.05);
    expect(showing(talk)).toBe("penny:1:a:1");
    talk.advance();
    run(talk, pennyIntervalSeconds + 0.05, { pennyPoints: ["a"] });
    expect(talk.showing).toBeNull();
    expect(heard.filter((entry) => entry === "penny:1:a")).toHaveLength(1);
  });

  it("let Penny sense at most once a minute, keeping points that come near meanwhile unheard", () => {
    const { heard, talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
    run(talk, 0.05, { pennyPoints: ["a"] });
    tapThrough(talk);
    run(talk, gapSeconds + 1, { pennyPoints: ["b"] });
    expect(talk.showing).toBeNull();
    expect(heard).not.toContain("penny:1:b");
    run(talk, pennyIntervalSeconds - gapSeconds - 1.2);
    run(talk, 0.05, { pennyPoints: ["c"] });
    expect(talk.showing).toBeNull();
    run(talk, 0.3);
    // When her interval ends she takes the nearest unheard place still in range, listed first; b,
    // which Ada has left, waits until it is next in range.
    run(talk, 0.05, { pennyPoints: ["d", "c"] });
    expect(showing(talk)).toBe("penny:1:d:0");
    expect(heard).toContain("penny:1:d");
    expect(heard).not.toEqual(expect.arrayContaining(["penny:1:b"]));
    expect(heard).not.toEqual(expect.arrayContaining(["penny:1:c"]));
    expect(talk.takeSensed()).toEqual(["penny:1:a", "penny:1:d"]);
    expect(talk.takeSensed()).toEqual([]);
  });
});

describe("Penny's points of interest", () => {
  const object = (id: string, kind: SpaceObject["kind"], x: number, extra = {}): SpaceObject => ({
    hp: 1,
    id,
    kind,
    radius: 10,
    x,
    y: 0,
    ...extra,
  });
  const flight = {
    objects: [
      object("workshop", "destination", pennyRange),
      object("salvagers", "destination", pennyRange + 1),
      object("growers", "destination", 100),
      object("station:1:0", "station", 200),
      object("cache", "pickup", 300, { amount: 5, role: "discovery" }),
      object("rock", "rock", 50),
      object("holodisk", "destination", 400),
    ],
    player: { x: 0, y: 0 },
  };

  it("are the undiscovered ones within range, even off screen, nearest first, never a cache", () => {
    expect(
      pennyPoints(
        {
          flight,
          holodiskWaypoint: false,
          progress: { known: ["growers"], stations: [] },
          range: pennyRange,
        },
        [],
      ),
    ).toEqual(["station:1:0", "workshop"]);
  });

  it("include the uncharted landmarks given within range, by distance", () => {
    const landmarks = [
      { id: "landmark:1:0", x: 250, y: 0 },
      { id: "landmark:1:1", x: pennyRange + 50, y: 0 },
    ];
    expect(
      pennyPoints(
        {
          flight,
          holodiskWaypoint: false,
          progress: { known: ["growers"], stations: [] },
          range: pennyRange,
        },
        landmarks,
      ),
    ).toEqual(["station:1:0", "landmark:1:0", "workshop"]);
  });

  it("include the guarded holodisk only while its waypoint shows", () => {
    expect(
      pennyPoints(
        {
          flight,
          holodiskWaypoint: true,
          progress: { known: ["growers"], stations: ["station:1:0"] },
          range: pennyRange,
        },
        [],
      ),
    ).toEqual(["holodisk", "workshop"]);
  });
});

describe("drone engagements in flight", () => {
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  /** A flight in galaxy far from any friendly place, with a pack of drones near Ada. */
  function engaged(
    galaxy: GalaxyNumber,
    archetype: EnemyArchetype,
    count: number,
    recovered: readonly GalaxyNumber[] = [],
  ): GameModel {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.state.unlocked = [1, 2, 3];
    // Past the lessons, arrival and first celebration, which would otherwise hold the drones' line
    // for the gap.
    model.state.achievements.unlocked.push("newNavigator");
    model.state.seenConversations.push(...lessonsHeard, `arrival:${galaxy}`);
    for (const held of recovered) {
      model.state.progress[held].holodisk = true;
    }
    model.startGalaxy(galaxy);
    const flight = model.state.flight!;
    flight.player = { x: flight.player.x + 6000, y: flight.player.y };
    endArrivalGrace(flight);
    flight.objects = Array.from({ length: count }, (_, index) => {
      const definition = enemyCatalog[archetype];
      const at = {
        x: flight.player.x + 150 * Math.cos((index * 2 * Math.PI) / count),
        y: flight.player.y + 150 * Math.sin((index * 2 * Math.PI) / count),
      };
      const id = `drone:${index}`;
      return {
        ...at,
        enemy: createEnemy(definition, { archetype, id, packId: null, phase: index }, at),
        hp: definition.hp,
        id,
        kind: "enemy" as const,
        radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
      };
    });
    flight.shots = [];
    for (let step = 0; step < 60 && !model.inDanger; step++) {
      model.step(0.05, idle);
    }
    expect(model.inDanger).toBe(true);
    return model;
  }

  it("call out a large pack once its drones engage Ada", () => {
    const model = engaged(1, "swarm", 6);
    expect(model.conversation).toMatchObject({ key: "warning:drones:0" });
    expect(model.conversation?.discoveryFadeEnd).toBeUndefined();
  });

  it("play no broadcast in Sunflower before any holodisk", () => {
    expect(engaged(1, "swarm", 6).conversation?.key).toBe("warning:drones:0");
  });

  it("broadcast the second line in Whirlpool with Sunflower's holodisk held", () => {
    const whirlpool = engaged(3, "fighter", 4, [1]).conversation;
    expect(whirlpool).toMatchObject({
      key: "archie:3:0",
      name: "Unknown voice",
      named: false,
      text: "All drones: find the holodisks. Bring them to me.",
    });
  });

  it("broadcast the third line in Cartwheel with two holodisks held, still unnamed", () => {
    const cartwheel = engaged(2, "swarm", 6, [1, 3]).conversation;
    expect(cartwheel).toMatchObject({
      key: "archie:2:0",
      name: "Unknown voice",
      named: false,
      text: "Someone is collecting my holodisks. Stop them.",
    });
  });

  // Each half flies its own engagement, so the halves are independent tests.
  describe("drops a stale broadcast and names Archie on a fresh three-disk broadcast", () => {
    it("drops the unnamed broadcast once the third disk is held", () => {
      const model = engaged(2, "swarm", 6, [1, 3]);
      expect(model.conversation).toMatchObject({ name: "Unknown voice", named: false });
      model.state.progress[2].holodisk = true;
      expect(model.conversation).toBeNull();
      expect(speakerName(model.state.progress, "archie")).toBe("Admiral Archie");
    });
    it("names Archie on the fresh broadcast", () => {
      const fresh = engaged(2, "swarm", 6, [1, 2, 3]);
      expect(fresh.conversation).toMatchObject({
        key: "archie:2:0",
        name: "Admiral Archie",
        named: true,
      });
    });
  });
});

describe("Archie's name tab", () => {
  it("reads Unknown voice until the third holodisk is inserted, from whichever galaxy", () => {
    const progress = { 1: { holodisk: true }, 2: { holodisk: false }, 3: { holodisk: true } };
    expect(speakerName(progress, "archie")).toBe("Unknown voice");
    expect(speakerName({ ...progress, 2: { holodisk: true } }, "archie")).toBe("Admiral Archie");
    expect(speakerName({ ...progress, 5: { holodisk: true } }, "archie")).toBe("Admiral Archie");
    expect(speakerName(progress, "astra")).toBe("Astra");
  });
});

describe("conversations in the game", () => {
  /**
   * Galaxy one's first flight with no drones and nothing for Penny near the start, so neither a
   * warning nor Penny comes before the first lesson.
   */
  // A first flight, with the heard conversations already heard.
  /** Removes the rocks that could take a shot held at `at`, so their chunks do not load them again. */
  function clearRocks(flight: FlightState, at: Vec): void {
    for (const object of flight.objects) {
      if (
        object.kind === "rock" &&
        Math.hypot(object.x - at.x, object.y - at.y) < object.radius + 50
      ) {
        flight.world.notables[object.id] = null;
      }
    }
    flight.objects = flight.objects.filter((object) => flight.world.notables[object.id] !== null);
  }
  function flying(heard: readonly string[] = []): GameModel {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    // As after a real first launch: the prologue and its achievement are behind Ada.
    model.state.prologueSeen = true;
    model.state.achievements.unlocked.push("newNavigator");
    model.state.seenConversations.push(...heard);
    model.startGalaxy(1);
    expect(model.state.mode).toBe("space");
    const flight = model.state.flight!;
    // No enemies, stations, discoveries or drifting debris, which can strike Ada and start a fight.
    const quiet = (object: SpaceObject) =>
      object.kind !== "enemy" &&
      object.kind !== "station" &&
      object.kind !== "debris" &&
      object.role !== "discovery";
    for (const object of flight.objects.filter((object) => !quiet(object))) {
      // A removal tombstone keeps the chunk from loading it again.
      flight.world.notables[object.id] = null;
    }
    flight.objects = flight.objects.filter(quiet);
    flight.shots = [];
    flight.dangerFor = 0;
    return model;
  }
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  const noticeSteps = lineSteps(2.5);
  const outOfAmmo = "Rapid Missile empty. Laser equipped.";

  it("show the touch and desktop wording with the speaker's name tab and side", () => {
    const model = flying();
    model.step(0.05, idle);
    expect(model.conversation).toMatchObject({
      desktop: "Move with WASD or the arrow keys.",
      mood: "neutral",
      name: "Astra",
      named: false,
      side: "right",
      speaker: "astra",
      text: "Fly with the {move}.",
    });
  });

  it("time each line from its start, for the speaking loop", () => {
    const model = flying();
    model.step(0.05, idle);
    expect(model.conversation?.elapsed).toBeCloseTo(0, 9);
    for (let i = 0; i < 10; i++) {
      model.step(0.05, idle);
    }
    expect(model.conversation?.elapsed).toBeCloseTo(0.5, 9);
    expect(model.conversation?.key).toBe("lesson:move:0");
  });

  it.each([
    ["destination", "reaction:mapped"],
    ["station", "reaction:station"],
  ] as const)("dwells on a newly mapped %s, then fades its last line", (kind, prefix) => {
    const model = flying([...lessonsHeard, "arrival:1"]);
    const flight = model.state.flight!;
    const id = "test:new-place";
    flight.objects.push({ ...flight.player, hp: 1, id, kind, radius: 30 });
    model.step(0.05, idle);
    expect(
      kind === "station" ? model.state.progress[1].stations : model.state.progress[1].known,
    ).toContain(id);
    // Penny can sense other nearby points before the lower-priority discovery chatter.
    for (let i = 0; i <= lineSteps(gapSeconds + 0.1); i++) {
      const current = model.conversation;
      if (current?.key.startsWith(prefix)) {
        break;
      }
      if (current) {
        model.dismissConversation();
      }
      model.step(0.05, idle);
    }
    const first = model.conversation!;
    expect(first?.key).toBe(`${prefix}:0`);
    expect(first.discoveryFadeEnd).toBeUndefined();
    for (let i = 0; i < lineSteps(lineDuration(first.text) - 0.05); i++) {
      model.step(0.05, idle);
    }
    expect(model.conversation?.key).toBe(first.key);
    model.step(0.05, idle);
    const last = model.conversation!;
    expect(last?.key).toBe(`${prefix}:1`);
    const end = lineDuration(last.text);
    expect(last.discoveryFadeEnd).toBe(end);
    for (let i = 0; i < lineSteps(end - 0.1); i++) {
      model.step(0.05, idle);
    }
    const beforeCover = model.conversation!;
    expect(beforeCover.elapsed).toBeCloseTo(end - 0.1, 8);
    model.state.dialogue = { choices: [], context: "test", text: "", title: "" };
    model.step(0.05, idle);
    expect(model.conversation).toBeNull();
    model.state.dialogue = null;
    expect(model.conversation).toEqual(beforeCover);
    model.step(0.05, idle);
    expect(model.conversation?.key).toBe(last.key);
    model.step(0.05, idle);
    expect(model.conversation?.key).not.toBe(last.key);
  });

  it("carry a line's mood: Ada's happy reply to the Stardust lesson", () => {
    const model = flying(["lesson:move", "lesson:aim"]);
    const { player } = model.state.flight!;
    model.state.flight!.objects.push({
      amount: 1,
      hp: 1,
      id: "test:stardust",
      kind: "pickup",
      radius: 4,
      x: player.x + 300,
      y: player.y,
    });
    model.step(0.05, idle);
    expect(model.conversation).toMatchObject({ key: "lesson:stardust:0", mood: "neutral" });
    for (let i = 0, steps = lineSteps(lineDuration(model.conversation!.text)); i < steps; i++) {
      model.step(0.05, idle);
    }
    expect(model.conversation).toMatchObject({
      key: "lesson:stardust:1",
      mood: "happy",
      speaker: "ada",
      text: "Like a magnet!",
    });
  });

  it("show a notice at once ahead of a line, which resumes once the notice clears", () => {
    const model = flying();
    model.step(0.05, idle);
    const key = model.conversation?.key;
    expect(key).toBe("lesson:move:0");
    model.state.flight!.dangerFor = 3;
    model.returnHome();
    // Danger ends at once, so no warning comes over the notice.
    model.state.flight!.dangerFor = 0;
    const refusal = model.state.notice;
    expect(REFUSAL_LINES.danger).toContain(refusal);
    // Astra speaks the refusal for its reading time, then it fades.
    expect(model.conversation).toMatchObject({
      refusal: true,
      speaker: "astra",
      text: model.state.notice,
    });
    expect(model.noticeOpacity).toBe(1);
    const { fadeMs, holdMs } = visualNoticeTiming("reading", refusal);
    for (let i = 0; i < lineSteps(holdMs / 1000); i++) {
      model.step(0.05, idle);
    }
    expect(model.noticeOpacity).toBe(1);
    for (let i = 0; i < lineSteps(fadeMs / 2000); i++) {
      model.step(0.05, idle);
    }
    expect(model.state.notice).toBe(refusal);
    expect(model.noticeOpacity).toBeCloseTo(0.5, 9);
    expect(model.conversation).toMatchObject({
      refusal: true,
      speaker: "astra",
      text: model.state.notice,
    });
    for (let i = 0; i < lineSteps(fadeMs / 2000); i++) {
      model.step(0.05, idle);
    }
    expect(model.state.notice).toBe("");
    expect(model.noticeOpacity).toBe(0);
    expect(model.conversation?.key).toBe(key);
  });

  it("show a notice over a lore line, which resumes where it was once the notice clears", () => {
    const model = flying(["lesson:move", "lesson:aim", "lesson:stardust", "lesson:dock"]);
    const lore = (key: string | undefined) =>
      CONVERSATIONS.find(({ id }) => key?.startsWith(`${id}:`))?.priority === "lore";
    for (let i = 0; i < 1200 && !lore(model.conversation?.key); i++) {
      model.step(0.05, idle);
    }
    const key = model.conversation?.key;
    expect(lore(key), key).toBe(true);
    model.step(0.05, idle);
    const elapsed = model.conversation!.elapsed;
    model.state.flight!.dangerFor = 3;
    model.returnHome();
    model.state.flight!.dangerFor = 0;
    model.step(0.05, idle);
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    expect(model.conversation).toMatchObject({
      refusal: true,
      speaker: "astra",
      text: model.state.notice,
    });
    model.dismissNotice();
    expect(model.conversation?.key).toBe(key);
    expect(model.conversation?.elapsed).toBeCloseTo(elapsed, 9);
  });

  it("dismiss a tapped notice at once, and resume the line under it", () => {
    const model = flying();
    model.step(0.05, idle);
    const key = model.conversation?.key;
    model.state.flight!.dangerFor = 3;
    model.returnHome();
    model.state.flight!.dangerFor = 0;
    model.step(0.05, idle);
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    expect(model.conversation).toMatchObject({
      refusal: true,
      speaker: "astra",
      text: model.state.notice,
    });
    model.dismissNotice();
    expect(model.noticeOpacity).toBe(0);
    expect(model.state.notice).toBe("");
    expect(model.conversation?.key).toBe(key);
  });

  it("gives the out-of-ammo notice its full dwell after the shot that emits it", () => {
    const model = flying();
    const flight = model.state.flight!;
    collectWeapon("rapidMissile", flight);
    flight.ammo.rapidMissile = 1;
    model.step(0.05, { ...idle, aim: { x: 0, y: -1 } });
    expect(model.state.notice).toBe(outOfAmmo);

    for (let i = 0; i < lineSteps(2); i++) {
      model.step(0.05, idle);
    }
    expect(model.noticeOpacity).toBe(1);
    model.step(0.05, idle);
    expect(model.noticeOpacity).toBeCloseTo(0.9, 9);
  });

  it("show a warning over a notice, which waits with its time and resumes after", () => {
    // Past the lessons, so nothing holds the warning for the gap.
    const model = flying([...lessonsHeard, "arrival:1"]);
    model.step(0.05, idle);
    expect(model.conversation).toBeNull();
    const flight = model.state.flight!;
    // Far from any friendly place with danger running and the shield low, as in a fight.
    flight.player.x += CONTENT.tuning.exclusionRadius * 3;
    clearRocks(flight, { x: flight.player.x, y: flight.player.y + 300 });
    flight.dangerFor = 5;
    // An enemy shot held in the battle square for 5 s keeps the danger running.
    flight.shots.push({
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "held",
      life: 5,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: flight.player.x,
      y: flight.player.y + 300,
    });
    flight.shield = (model.shieldMax * CONVERSATION_TUNING.shieldLowFraction) / 2;
    // Freshly hit, so the recharge delay outlasts the test and ore guidance stays out of it.
    flight.sinceDamage = 0;
    // Firing the last missile empties the launcher: an ordinary notice names it.
    collectWeapon("rapidMissile", flight);
    flight.ammo.rapidMissile = 1;
    model.step(0.05, { ...idle, aim: { x: 0, y: -1 } });
    expect(model.state.notice).toBe(outOfAmmo);
    model.step(0.05, idle);
    expect(model.conversation?.key).toBe("warning:shieldLow:0");
    expect(model.warningShowing).toBe(true);
    for (let i = 0; i < 60; i++) {
      model.step(0.05, idle);
    }
    void model.conversation;
    closeConversation(model);
    expect(model.warningShowing).toBe(false);
    expect(model.conversation).toBeNull();
    // The warning held the notice at its initial opacity.
    for (let i = 0; i < noticeSteps - 3; i++) {
      model.step(0.05, idle);
    }
    expect(model.state.notice).toBe(outOfAmmo);
    for (let i = 0; i < 3; i++) {
      model.step(0.05, idle);
    }
    expect(model.state.notice).toBe("");
    expect(model.noticeOpacity).toBe(0);
  });

  it("show a press refusal over a warning, which starts once the refusal clears", () => {
    const model = flying([...lessonsHeard, "arrival:1"]);
    model.step(0.05, idle);
    expect(model.conversation).toBeNull();
    const flight = model.state.flight!;
    flight.player.x += CONTENT.tuning.exclusionRadius * 3;
    clearRocks(flight, { x: flight.player.x, y: flight.player.y + 300 });
    flight.dangerFor = 5;
    // The held shot outlasts the refusal, so the danger and the warning's trigger hold.
    flight.shots.push({
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "held",
      life: 60,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: flight.player.x,
      y: flight.player.y + 300,
    });
    flight.shield = (model.shieldMax * CONVERSATION_TUNING.shieldLowFraction) / 2;
    model.returnHome();
    const refusal = model.state.notice;
    expect(REFUSAL_LINES.danger).toContain(refusal);
    // The shield-low warning waits under the refusal, which runs its full reading time.
    const refusalSteps = lineSteps(lineDuration(refusal));
    for (let i = 0; i < refusalSteps - 2; i++) {
      model.step(0.05, idle);
      expect(model.conversation).toMatchObject({
        refusal: true,
        speaker: "astra",
        text: model.state.notice,
      });
      expect(model.warningShowing).toBe(false);
    }
    expect(model.state.notice).toBe(refusal);
    model.step(0.05, idle);
    model.step(0.05, idle);
    expect(model.state.notice).toBe("");
    model.step(0.05, idle);
    expect(model.conversation?.key).toBe("warning:shieldLow:0");
  });

  it("freeze under a story panel and resume with the flight", () => {
    const model = flying();
    model.step(0.05, idle);
    const before = model.conversation;
    expect(before).not.toBeNull();
    const { elapsed, key } = before!;
    model.state.dialogue = { choices: [], context: "test", text: "", title: "" };
    for (let i = 0; i < 200; i++) {
      model.step(0.05, idle);
    }
    expect(model.conversation).toBeNull();
    model.state.dialogue = null;
    expect(model.conversation).toMatchObject({ elapsed, key });
    for (
      let i = 0, steps = lineSteps(conversationLineDuration(before!, false) - elapsed);
      i < steps;
      i++
    ) {
      model.step(0.05, idle);
    }
    expect(model.conversation?.key).not.toBe(key);
  });

  it("close only the line on show on a tap, giving the next its full time, and never replay", () => {
    const model = flying(["lesson:move", "lesson:aim"]);
    const { player } = model.state.flight!;
    model.state.flight!.objects.push({
      amount: 1,
      hp: 1,
      id: "test:stardust",
      kind: "pickup",
      radius: 4,
      x: player.x + 300,
      y: player.y,
    });
    model.step(0.05, idle);
    expect(model.conversation?.key).toBe("lesson:stardust:0");
    model.dismissConversation();
    expect(model.conversation).toMatchObject({ elapsed: 0, key: "lesson:stardust:1" });
    for (let i = 1; i < lineSteps(lineDuration(model.conversation!.text)); i++) {
      model.step(0.05, idle);
    }
    expect(model.conversation?.key).toBe("lesson:stardust:1");
    model.dismissConversation();
    expect(model.conversation).toBeNull();
    expect(model.state.seenConversations).toContain("lesson:stardust");
    for (let i = 0; i < 600; i++) {
      model.step(0.05, idle);
      expect(model.conversation?.key ?? "").not.toMatch(/^lesson:stardust:/u);
    }
  });

  it("save what was heard with story progress and do not repeat it after a reload", () => {
    const model = flying();
    model.step(0.05, idle);
    void model.conversation;
    model.dismissConversation();
    const saved = model.save();
    expect(restoreSave(saved)?.seenConversations).toContain("lesson:move");
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    resumed.step(0.05, idle);
    expect(resumed.conversation?.key).not.toBe("lesson:move:0");
  });

  it("rejects a malformed seen-conversations list", () => {
    const fresh = JSON.parse(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).save()) as Record<
      string,
      unknown
    >;
    expect(restoreSave({ ...fresh, seenConversations: [1] })).toBeNull();
  });
});

describe("line pools", () => {
  /** The variant ids a pool shows over plays, each tapped through and its cooldown waited out. */
  /** Each play at a new place the repeat distance on, so only the repeat time holds it back. */
  function plays(talk: ConversationDirector, count: number, facts: Partial<ConversationFacts>) {
    const ids: string[] = [];
    for (let play = 0; play < count; play++) {
      const position = { x: play * CONVERSATION_TUNING.repeatDistance, y: 0 };
      for (let guard = 0; guard < 4000 && !talk.showing; guard++) {
        run(talk, 0.05, { ...facts, position });
      }
      ids.push(talk.showing?.conversation.id ?? "");
      tapThrough(talk);
    }
    return ids;
  }

  it("give every repeating trigger a pool of variants on one theme", () => {
    const pools = new Map<string, (typeof CONVERSATIONS)[number][]>();
    for (const conversation of CONVERSATIONS) {
      if (conversation.pool) {
        pools.set(conversation.pool, [...(pools.get(conversation.pool) ?? []), conversation]);
      }
    }
    expect(
      Object.fromEntries([...pools].map(([pool, variants]) => [pool, variants.length])),
    ).toEqual({
      penny: 5,
      "reaction:capital": 3,
      "reaction:frigate": 3,
      "reaction:leaving": 4,
      "reaction:mapped": 4,
      "reaction:return": 3,
      "reaction:seam": 4,
      "reaction:station": 4,
      "warning:drones": 5,
      "warning:shieldLow": 4,
    });
    for (const variants of pools.values()) {
      expect(
        new Set(
          variants.map(({ priority, repeat, trigger }) =>
            JSON.stringify([priority, repeat, trigger]),
          ),
        ).size,
      ).toBe(1);
    }
    for (const { lines } of pools.get("warning:shieldLow")!) {
      expect(lines[0]!.text.startsWith("Shield low!")).toBe(true);
    }
    for (const { lines } of pools.get("penny")!) {
      expect(lines[0]).toEqual({ mood: "happy", speaker: "penny", text: "Woof! Woof!" });
    }
  });

  it("draw a pool in a shuffled order, each variant once a shuffle, never one twice in a row", () => {
    // The first shuffle keeps the copy's order; the second would open on the fourth variant, the
    // last one drawn, so it moves to the shuffle's end.
    const values = [0.99, 0.99, 0.99, 0, 0.99, 0.99];
    const random = () => values.shift() ?? 0.99;
    const talk = new ConversationDirector(
      CONVERSATIONS,
      [...lessonsHeard, "arrival:1", ...quietHeard],
      random,
    );
    talk.beginFlight(1);
    expect(plays(talk, 8, { newlyMapped: ["landmark"] }).map((id) => id.split(":")[2])).toEqual([
      "1",
      "2",
      "3",
      "4",
      "2",
      "3",
      "1",
      "4",
    ]);
  });

  it("react to each newly mapped place and station, with their own pools", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
    expect(plays(talk, 2, { newlyMapped: ["landmark"] })).toEqual([
      "reaction:mapped:1",
      "reaction:mapped:2",
    ]);
    expect(plays(talk, 2, { newStation: true })).toEqual([
      "reaction:station:1",
      "reaction:station:2",
    ]);
  });

  it("greet a return to a mapped station once per station each flight, past the repeat memory", () => {
    const { talk } = director(1, [...lessonsHeard, "arrival:1", ...quietHeard]);
    // In range as the flight starts: no return.
    run(talk, 0.05, { stationsNear: ["a"] });
    run(talk, gapSeconds);
    expect(talk.showing).toBeNull();
    // Mapped as Ada arrives: the station's own reaction, no return.
    run(talk, 0.05, { newStation: true, stationsDiscovered: ["b"], stationsNear: ["b"] });
    expect(showing(talk)).toBe("reaction:station:0");
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    run(talk, 0.05, { stationsNear: ["a"] });
    expect(showing(talk)).toBe("return:1:a:0");
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    // Every return shares the pool's repeat key: another station's waits for the repeat memory.
    run(talk, 0.05, { stationsNear: ["a"] });
    run(talk, 0.05, { stationsNear: ["b"] });
    expect(talk.showing).toBeNull();
    const far = { x: CONVERSATION_TUNING.repeatDistance, y: 0 };
    run(talk, CONVERSATION_TUNING.repeatSeconds, { position: far });
    run(talk, 0.05, { position: far, stationsNear: ["b"] });
    expect(showing(talk)).toBe("return:1:b:0");
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    run(talk, gapSeconds, { stationsNear: ["a"] });
    expect(talk.showing).toBeNull();
    // A return left before it plays is dropped.
    talk.beginFlight(1);
    run(talk, 0.05);
    run(talk, 0.05, { dronesNear: true, inDanger: true, stationsNear: ["a"] });
    tapThrough(talk);
    run(talk, gapSeconds + 0.05);
    expect(talk.showing).toBeNull();
  });

  it("meet the Cobbles, the whale family and the Voron once per save, on their cues", () => {
    const { heard, talk } = director(3, [...lessonsHeard, "arrival:3"]);
    run(talk, 0.05, { encounters: ["familyInSight", "stationNear"] });
    expect(tapThrough(talk)).toEqual([
      "meeting:3:family:0",
      "meeting:3:family:1",
      "meeting:3:family:2",
    ]);
    run(talk, gapSeconds + 0.05, { encounters: ["stationNear"] });
    expect(tapThrough(talk)).toEqual(["meeting:3:voron:0", "meeting:3:voron:1"]);
    talk.beginFlight(3);
    run(talk, gapSeconds + 0.05, { encounters: ["familyInSight", "stationNear"] });
    expect(talk.showing).toBeNull();
    const cartwheel = director(2, [...lessonsHeard, "arrival:2"]);
    run(cartwheel.talk, 0.05, { encounters: ["hubNear"] });
    expect(showing(cartwheel.talk)).toBe("meeting:2:cobbles:0");
    // Each galaxy's cue names its own people.
    expect(heard).toEqual(expect.arrayContaining(["meeting:3:family", "meeting:3:voron"]));
    const sunflower = director(1, [...lessonsHeard, "arrival:1"]);
    run(sunflower.talk, gapSeconds, { encounters: ["hubNear", "stationNear"] });
    expect(sunflower.talk.showing).toBeNull();
  });
});

describe("Use conversation paging", () => {
  const copy = {
    lines: [
      { speaker: "Clover", text: "First" },
      { id: "last", speaker: "Ada", text: "Last" },
    ],
    party: "Clover",
    topicExit: { label: "Read last line", target: "last" },
    topics: [
      {
        id: "question",
        label: "Question",
        lines: [{ speaker: "Clover", text: "Answer" }],
        returnTo: "topics",
      },
    ] satisfies InteractionTopic[],
  };
  const panel = {
    choices: [
      { id: "take", label: "Accept" },
      { id: "skip", label: "Not now" },
    ],
    context: "grower",
    text: "old",
    title: "Grower",
  };

  it("offers Skip on linear pages only while the immediate successor also offers Next", () => {
    const run = new InteractionConversation();
    run.show(
      {
        ...copy,
        lines: [copy.lines[0]!, { speaker: "Ada", text: "Middle" }, copy.lines[1]!],
        topics: [],
      },
      panel,
    );

    expect(run).toMatchObject({ canSkip: true, hasPrevious: false, nextAction: "page" });
    run.advance();
    expect(run.line?.text).toBe("Middle");
    expect(run).toMatchObject({ canSkip: false, hasPrevious: true, nextAction: "page" });
    run.advance();
    expect(run.line?.text).toBe("Last");
    expect(run).toMatchObject({ canSkip: false, hasPrevious: true, nextAction: undefined });
    expect(run.choices).toEqual(panel.choices);
    run.previous();
    expect(run.line?.text).toBe("Middle");
  });

  it("goes back to the current page's parent, never to the last page shown", () => {
    const run = new InteractionConversation();
    const answer = ["A1", "A2"].map((text) => ({ speaker: "Clover", text }));
    run.show(
      {
        ...copy,
        lines: [{ speaker: "Clover", text: "Start" }, copy.lines[1]!],
        topics: [{ id: "a", label: "Branch A", lines: answer, returnTo: "topics" }],
      },
      panel,
    );
    const text = () => run.line?.text;
    run.topicAction("a")();
    run.advance();
    expect(text()).toBe("A2");
    run.previous();
    expect(text()).toBe("A1");
    run.advance();
    expect(text()).toBe("A2");
    run.previous();
    expect(text()).toBe("A1");
    run.previous();
    expect(text()).toBe("Start");
    expect(run.hasPrevious).toBe(false);

    // The topic list Ada returns to after an answer is the opening page, with no Previous.
    run.topicAction("a")();
    run.advance();
    run.advance();
    expect([text(), run.topicExitLabel, run.hasPrevious]).toEqual([
      "Start",
      "Read last line",
      false,
    ]);
    run.previous();
    expect([text(), run.completedTopic("a")]).toEqual(["Start", true]);
    run.topicExitAction()();
    run.previous();
    expect(text()).toBe("Start");
  });

  it("goes back from Skip's landing page to its parent, not to the page Skip left", () => {
    const run = new InteractionConversation();
    const lines = ["One", "Two", "Three", "Four"].map((text) => ({ speaker: "Clover", text }));
    run.show({ lines, party: copy.party, topics: [] }, panel);
    run.skip();
    expect(run.line?.text).toBe("Four");
    run.previous();
    expect(run.line?.text).toBe("Three");
  });

  it("offers Skip for a known linear panel successor without applying a model action to inspect it", () => {
    const run = new InteractionConversation();
    const linear = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    const singleLine = { ...copy, lines: [copy.lines[0]!], topics: [] };
    run.show(singleLine, linear, true);
    expect(run).toMatchObject({ canSkip: false, forwardLabel: "next", nextAction: "continue" });

    const apply = vi.fn(() => run.show(singleLine, { ...linear, context: "successor" }, true));
    run.choose("continue", apply);
    expect(run).toMatchObject({ canSkip: false, forwardLabel: "next", nextAction: "continue" });
    run.previous();
    expect(run).toMatchObject({ canSkip: true, forwardLabel: "next", nextAction: "continue" });
    run.skip();
    expect(run.afterAppliedOutcome).toBe(false);
    expect(apply).toHaveBeenCalledOnce();
  });

  it("reports the live panel, for which a repeated show keeps its page", () => {
    const run = new InteractionConversation();
    const linear = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    const twoPages = { ...copy, topics: [] };
    expect(run.shows(linear)).toBe(false);
    run.show(twoPages, linear);
    run.advance();
    const line = run.line;
    expect(run.shows(linear)).toBe(true);
    expect(run.shows({ ...linear })).toBe(false);
    run.show({ ...twoPages, lines: [] }, linear, true);
    expect(run.line).toBe(line);
    run.hide();
    expect(run.shows(linear)).toBe(false);
  });

  it("uses Next for another page, Done at a generic end, and preserves a named outcome", () => {
    const run = new InteractionConversation();
    const linear = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    const twoPages = { ...copy, topics: [] };
    run.show(twoPages, linear);
    expect(run).toMatchObject({ canSkip: false, forwardLabel: "next" });
    run.advance();
    expect(run).toMatchObject({ canSkip: false, forwardLabel: "done" });

    const named = { id: "continue", label: "Take the holodisk" };
    run.show(twoPages, { ...panel, choices: [named] }, true);
    run.advance();
    expect(run.forwardLabel).toBeUndefined();
    expect(run.choices).toEqual([named]);
  });

  it("puts a story panel's resume action and outcome choices on the quest route", () => {
    const run = new InteractionConversation();
    const story = {
      ...panel,
      choices: [
        { id: "continue", label: "Fly on" },
        { id: "changeApproach", label: "Change approach" },
      ],
      presentation: { category: "story" as const },
    };
    run.show(copy, story);
    expect(run.routeTopicExit).toBe(true);
    run.topicAction("question")();
    expect(run.routeChoice("continue")).toBe(false);
    expect(run.routeForward).toBe(false);
    run.previous();
    run.topicExitAction()();
    expect(run.choices.map(({ id }) => run.routeChoice(id))).toEqual([true, false]);

    const job = new InteractionConversation();
    job.show(copy, { ...panel, presentation: { category: "job" as const } });
    expect(job.routeTopicExit).toBe(false);
    job.topicExitAction()();
    expect(job.choices.some(({ id }) => job.routeChoice(id))).toBe(false);
  });

  it("keeps a pending choice after Skip and never applies an outcome", () => {
    const run = new InteractionConversation();
    run.show(copy, panel);
    expect(run.choices).toEqual([]);
    run.skip();
    expect(run.line?.text).toBe("Last");
    expect(run.choices).toEqual(panel.choices);
    run.skip();
    expect(run.choices).toEqual(panel.choices);
  });

  it("retraces scoped forks and marks only a completed optional thread", () => {
    const run = new InteractionConversation();
    const child = {
      id: "details",
      label: "Nested choice",
      lines: [{ speaker: "Ada", text: "Nested answer" }],
      returnTo: "topics",
    } as const;
    const { id, label, lines } = copy.topics[0]!;
    run.show(
      {
        ...copy,
        topics: [{ choices: [child], id, label, lines }],
      },
      panel,
    );
    // The topic list and the fork each show on the page of the line that introduces them.
    expect(run).toMatchObject({ canSkip: false, hasPrevious: false, nextAction: undefined });
    expect(run.line?.text).toBe("First");
    expect(run.topics.map(({ label }) => label)).toEqual(["Question"]);
    run.topicAction("question")();
    expect(run).toMatchObject({ canSkip: false, hasPrevious: true, nextAction: undefined });
    expect(run.line?.text).toBe("Answer");
    expect(run.topics).toEqual([child]);
    run.topicAction("details")();
    expect(run.line?.text).toBe("Nested answer");
    run.previous();
    expect(run.topics).toEqual([child]);
    expect(run.completedTopic("details")).toBe(false);
    run.previous();
    expect(run.line?.text).toBe("First");
    expect(run.completedTopic("question")).toBe(false);

    run.topicAction("question")();
    run.topicAction("details")();
    run.advance();
    expect(run.topics.map(({ label }) => label)).toEqual(["Question"]);
    expect(run.completedTopic("question")).toBe(true);
    // The returned topic list opens the conversation, so it has no Previous.
    expect(run.hasPrevious).toBe(false);
    run.previous();
    expect(run.topics.map(({ label }) => label)).toEqual(["Question"]);
    run.topicExitAction()();
    expect(run.choices).toEqual(panel.choices);
    run.previous();
    expect(run.completedTopic("question")).toBe(true);
    expect(panel.choices).toHaveLength(2);
  });

  it("scopes shared child IDs to their branch and rejects stale actions after Previous", () => {
    const run = new InteractionConversation();
    const answer = (id: string, text: string) => ({
      id,
      label: "Details",
      lines: [{ speaker: "Ada", text }],
      returnTo: "topics" as const,
    });
    run.show(
      {
        ...copy,
        topics: [
          { choices: [answer("details", "First answer")], id: "first", label: "First", lines: [] },
          {
            choices: [answer("details", "Second answer")],
            id: "second",
            label: "Second",
            lines: [],
          },
        ],
      },
      panel,
    );
    run.topicAction("first")();
    const stale = run.topicAction("details");
    stale();
    expect(run.line?.text).toBe("First answer");
    run.previous();
    stale();
    expect(run.topics.map(({ id }) => id)).toEqual(["details"]);
    expect(run.completedTopic("details")).toBe(false);
    run.topicAction("details")();
    run.advance();
    expect(run.completedTopic("first")).toBe(true);
    expect(run.completedTopic("second")).toBe(false);
    run.topicAction("second")();
    stale();
    expect(run.topics.map(({ id }) => id)).toEqual(["details"]);
    expect(run.completedTopic("details")).toBe(false);
    run.topicAction("details")();
    expect(run.line?.text).toBe("Second answer");
    run.advance();
    expect(run.completedTopic("second")).toBe(true);
  });

  it("does not offer duplicate IDs, missing returns, or invalid nested choices", () => {
    const option = copy.topics[0]!;
    const invalid = [
      [option, { ...option, label: "Collision" }],
      [{ ...option, id: " " }],
      [{ ...option, returnTo: "missing" }],
      [{ ...option, lines: [] }],
      [{ choices: [option, option], id: "branch", label: "Branch", lines: [] }],
    ];
    for (const topics of invalid) {
      const run = new InteractionConversation();
      run.show({ ...copy, topics: topics as InteractionTopic[] }, panel);
      run.advance();
      expect(run.topicExitLabel).toBeUndefined();
      expect(run.topics).toEqual([]);
      expect(run.line?.text).toBe("Last");
      expect(run.choices).toEqual(panel.choices);
    }
  });

  it("uses the declared main line after a topic without applying an outcome", () => {
    const run = new InteractionConversation();
    run.show(
      {
        ...copy,
        lines: [
          { ...copy.lines[0]!, id: "opening" },
          { id: "unrelated", speaker: "Ada", text: "Different continuation" },
          { ...copy.lines[1]!, id: "answer" },
        ],
        topicExit: { label: "Ask about the answer", target: "answer" },
      },
      panel,
    );
    run.topicAction("question")();
    run.advance();
    expect(run.completedTopic("question")).toBe(true);
    expect(run.topicExitLabel).toBe("Ask about the answer");
    run.topicExitAction()();
    expect(run.line?.id).toBe("answer");
    expect(run.choices).toEqual(panel.choices);
    run.previous();
    expect(run.completedTopic("question")).toBe(true);
    expect(run.topicExitLabel).toBe("Ask about the answer");
  });

  it.each([
    { label: "Missing target", target: "absent" },
    { label: "Opening would loop", target: "opening" },
    { label: "Duplicate target", target: "duplicate" },
    { label: " ", target: "end" },
  ])(
    "keeps the main exchange linear instead of opening an invalid topic hub: $label",
    (topicExit) => {
      const run = new InteractionConversation();
      run.show(
        {
          ...copy,
          lines: [
            { ...copy.lines[0]!, id: "opening" },
            { ...copy.lines[1]!, id: "duplicate" },
            { id: "duplicate", speaker: "Ada", text: "Another line" },
            { id: "end", speaker: "Ada", text: "Done" },
          ],
          topicExit,
        },
        panel,
      );
      expect(run.nextAction).toBe("page");
      run.advance();
      expect(run.topicExitLabel).toBeUndefined();
      expect(run.topics).toEqual([]);
      expect(run.line?.text).toBe("Last");
      run.topicExitAction()();
      expect(run.line?.text).toBe("Last");
      expect(run.nextAction).toBe("page");
    },
  );

  it("keeps a malformed one-line optional exchange escapable at its existing outcome", () => {
    const run = new InteractionConversation();
    const linear = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    run.show({ ...copy, lines: [copy.lines[0]!] }, linear);
    expect(run.topicExitLabel).toBeUndefined();
    expect(run.topics).toEqual([]);
    expect(run.canSkip).toBe(false);
    expect(run.line?.text).toBe("First");
    expect(run.nextAction).toBe("continue");
  });

  it("retains completion across station screens and clears it on undock or standalone close", () => {
    const run = new InteractionConversation();
    run.setDocked("station:1,2");
    const open = () => run.show(structuredClone(copy), { ...panel });
    open();
    run.topicAction("question")();
    run.advance();
    expect(run.completedTopic("question")).toBe(true);
    run.hide();
    open();
    expect(run.completedTopic("question")).toBe(true);
    run.setDocked(undefined);
    open();
    expect(run.completedTopic("question")).toBe(false);
    run.topicAction("question")();
    run.advance();
    run.hide();
    open();
    expect(run.completedTopic("question")).toBe(false);
  });

  it("returns from a model fork to its actual preceding page without replaying an applied outcome", () => {
    const run = new InteractionConversation();
    const linear = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    const intro = { ...copy, topics: [] };
    const fork = { ...panel, context: "fork" };
    run.show(intro, linear);
    run.advance();
    const apply = vi.fn(() => run.show({ ...intro, lines: [intro.lines[0]!] }, fork));
    run.choose("continue", apply);
    expect(run.atChoice).toBe(true);
    run.previous();
    expect(run.line?.text).toBe("Last");
    expect(run.canSkip).toBe(false);
    run.show(intro, fork);
    expect(run.line?.text).toBe("Last");
    run.choose("continue", apply);
    expect(run.atChoice).toBe(true);
    expect(apply).toHaveBeenCalledOnce();
  });

  it("retains pending meaningful choices and leaves their outcome to explicit model selection", () => {
    const run = new InteractionConversation();
    const guarded = {
      ...panel,
      choices: [
        { id: "take", label: "Accept", refused: true },
        { id: "skip", label: "Not now" },
      ],
    };
    const before = structuredClone(guarded);
    run.show(copy, guarded);
    run.skip();
    expect(run.line?.text).toBe("Last");
    for (let press = 0; press < 3; press++) {
      run.advance();
      run.skip();
    }
    expect(run.choices).toEqual(guarded.choices);
    expect(run.atChoice).toBe(true);
    expect(guarded).toEqual(before);
  });

  it("skips optional background without selecting a topic and stops before material outcomes", () => {
    const run = new InteractionConversation();
    const before = structuredClone(panel);
    run.show(copy, panel);
    expect(run.atChoice).toBe(false);
    run.skip();
    expect(run.line?.text).toBe("Last");
    expect(run.topics).toEqual([]);
    expect(run.choices).toEqual(panel.choices);
    expect(run.atChoice).toBe(true);
    run.skip();
    expect(run.choices).toEqual(panel.choices);
    expect(panel).toEqual(before);
  });

  it("guards an active activity's Continue alternative and drop confirmation as decisions", () => {
    for (const choices of [
      [
        { id: "drop", label: "Drop" },
        { id: "continue", label: "Continue" },
      ],
      [
        { id: "confirmDrop", label: "Drop" },
        { id: "cancel", label: "Cancel" },
      ],
    ]) {
      const run = new InteractionConversation();
      run.show(copy, { ...panel, choices });
      run.skip();
      expect(run.atChoice).toBe(true);
      run.advance();
      run.skip();
      expect(run.choices).toEqual(choices);
    }
  });

  it("treats single action options as material regardless of a Continue display label", () => {
    for (const id of ["take", "deliver", "confirmDrop"]) {
      const run = new InteractionConversation();
      const choices = [{ id, label: "Continue" }];
      run.show(copy, { ...panel, choices });
      run.skip();
      expect(run.atChoice).toBe(true);
      run.skip();
      expect(run.choices).toEqual(choices);
    }
  });

  it("exempts only the canonical Continue action whose current contexts advance text without outcomes", () => {
    const contexts: (readonly [GalaxyNumber, string])[] = Object.entries(CONTENT.chapters).flatMap(
      ([galaxy, chapter]) =>
        Object.keys(chapter.dialogue).map(
          (context) => [Number(galaxy) as GalaxyNumber, context] as const,
        ),
    );
    contexts.push(...["salvage", "tow", "deliver"].map((context) => [1, context] as const));
    const models = new Map(
      [...new Set(contexts.map(([galaxy]) => galaxy))].map((galaxy) => {
        const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
        model.state.unlocked = [galaxy];
        model.startGalaxy(galaxy);
        return [galaxy, model] as const;
      }),
    );
    for (const [galaxy, context] of contexts) {
      const model = models.get(galaxy)!;
      if (context === "holodiskHandover") {
        model.state.progress[galaxy].holodisk = true;
      }
      const complete = { ...panel, choices: [{ id: "continue", label: "Continue" }], context };
      model.state.dialogue = complete;
      const before = structuredClone({ ...model.state, dialogue: null });
      const run = new InteractionConversation();
      run.show(copy, complete);
      run.skip();
      expect(run.atChoice, `${galaxy}:${context}`).toBe(false);
      model.choose("continue");
      expect({ ...model.state, dialogue: null }, `${galaxy}:${context}`).toEqual(before);
    }
  });

  it("keeps a plain completion available once without applying or inventing an outcome", () => {
    const run = new InteractionConversation();
    const complete = { ...panel, choices: [{ id: "continue", label: "Continue" }] };
    const before = structuredClone(complete);
    run.show(copy, complete);
    run.skip();
    run.advance();
    run.skip();
    expect(run.line?.text).toBe("Last");
    expect(run.choices).toEqual(complete.choices);
    expect(run.atChoice).toBe(false);
    expect(complete).toEqual(before);
    run.reset();
    expect(run.choices).toEqual([]);
    expect(run.topics).toEqual([]);
    expect(run.line).toBeNull();
    expect(run.atOutcome).toBe(false);
  });

  it("preserves the page on render and resets for a new model panel", () => {
    const run = new InteractionConversation();
    run.show(copy, panel);
    run.topicExitAction()();
    run.show(copy, panel);
    expect(run.line?.text).toBe("Last");
    run.show(copy, { ...panel });
    expect(run.line?.text).toBe("First");
  });
});

describe("Use copy resolution", () => {
  const panel = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "holodiskHandover",
    text: "",
    title: "Salvager",
  };
  it("resolves every topic exit through its production copy adapter", () => {
    function assertExit(
      context: Parameters<typeof interactionCopy>[0],
      page: Parameters<typeof interactionCopy>[1],
    ) {
      const copy = interactionCopy(context, page);
      expect(copy.topics.length, page.context).toBeGreaterThan(0);
      const edge = copy.topicExit;
      expect(edge?.label, page.context).toBeTruthy();
      expect(copy.lines.filter(({ id }) => id === edge?.target)).toEqual([copy.lines[1]]);
      const run = new InteractionConversation();
      run.show(copy, page);
      expect(run.line).toBe(copy.lines[0]);
      expect(run.topicExitLabel).toBe(edge?.label);
      expect(run).toMatchObject({ canSkip: false, hasPrevious: false });
      const topic = copy.topics[0]!;
      run.topicAction(topic.id)();
      run.advance();
      expect(run.completedTopic(topic.id)).toBe(true);
      run.topicExitAction()();
      expect(run.line).toBe(copy.lines[1]);
      run.previous();
      expect(run.topicExitLabel).toBe(edge?.label);
      expect(run.completedTopic(topic.id)).toBe(true);
    }
    for (const visit of topicConversationVisits()) {
      assertExit(visit.context, visit.panel);
    }
    const lead = interactionCopy(3, { ...panel, context: "holodiskLead" });
    expect(lead.topics).toEqual([]);
    expect(lead.topicExit).toBeUndefined();
  });

  it("keeps a completed docked topic attached to its authored option after reordering", () => {
    const hub = { ...panel, context: "hub" };
    const authored = interactionCopy(2, hub);
    // A second option to reorder against the Hub's one authored topic.
    const copy = {
      ...authored,
      topics: [
        ...authored.topics,
        {
          id: "fixture-topic",
          label: "Fixture question?",
          lines: [{ speaker: "Quartz", text: "Fixture answer." }],
          returnTo: "topics" as const,
        },
      ],
    };
    const run = new InteractionConversation();
    run.setDocked("hub");
    run.show(copy, hub);
    run.advance();
    const stale = run.topicAction("ore-for-shields");
    const staleExit = run.topicExitAction();
    stale();
    expect(run.line?.speaker).toBe("Astra");
    expect(run.line?.text).toContain("needs ore");
    run.advance();
    run.hide();
    run.show({ ...copy, topics: [...copy.topics].reverse() }, { ...hub });
    run.advance();
    expect(run.topics.map(({ id }) => id)).toEqual(["fixture-topic", "ore-for-shields"]);
    stale();
    staleExit();
    expect(run.topicExitLabel).toBe("Ask where to find ore");
    expect(run.completedTopic("fixture-topic")).toBe(false);
    expect(run.completedTopic("ore-for-shields")).toBe(true);
    run.topicAction("fixture-topic")();
    expect(run.line?.text).toBe("Fixture answer.");
  });

  it("offers Wick's main question once and leads from his answer to the beacon", () => {
    const arrival = { ...panel, context: "andromeda:arrival", title: "Wick" };
    const run = new InteractionConversation();
    run.show(interactionCopy({ galaxy: 5, progress: { stage: 0 } }, arrival), arrival);
    run.advance();
    expect(run.topicExitLabel).toBe("Are the ships all right?");
    expect(run.topics.map(({ label }) => label)).toEqual(["What do beacons do?"]);
    expect(run.canSkip).toBe(false);
    run.topicAction("beacon-purpose")();
    run.advance();
    expect(run.completedTopic("beacon-purpose")).toBe(true);
    run.topicExitAction()();
    expect(run.line).toMatchObject({
      speaker: "Wick",
      text: "They keep getting lost. It must be Archie's drones. Everyone's scared to fly.",
    });
    run.advance();
    expect(run.line?.text).toBe(
      "See that bright spiral? It's easy to get lost there without beacons.",
    );
    run.advance();
    expect(run.line?.text).toBe("I'll go take a look at that beacon.");
    expect(run.choices).toEqual(arrival.choices);
    expect(run.atOutcome).toBe(true);
    run.previous();
    run.previous();
    run.previous();
    expect(run.topicExitLabel).toBe("Are the ships all right?");
    expect(run.completedTopic("beacon-purpose")).toBe(true);
  });

  it("gives Sunflower's handover to Rivet while Ada and Astra speak as themselves", () => {
    const copy = interactionCopy(1, panel);
    expect(copy.party).toBe("Rivet");
    expect(copy.lines.map(({ speaker }) => speaker)).toEqual(["Rivet", "Ada", "Astra", "Rivet"]);
  });
  it("resolves Phantom party, lines and topics by liberation order without changing the actual target", () => {
    const context = {
      galaxy: 6,
      progress: { phantom: { broken: [], flagshipKnown: false, freed: [] as string[] }, stage: 0 },
    };
    const actual = { ...panel, context: "phantom.phantomSettlement3" };
    const before = structuredClone(actual);
    expect(interactionCopy(context, actual)).toEqual(
      INTERACTION_COPY["6.phantom.phantomSettlement1"],
    );
    context.progress.phantom.freed.push("phantomSettlement3", "phantomSettlement2");
    expect(interactionCopy(context, { ...panel, context: "phantom.phantomSettlement1" })).toEqual(
      INTERACTION_COPY["6.phantom.phantomSettlement3"],
    );
    context.progress.phantom.freed.push("phantomSettlement1");
    expect(interactionCopy(context, actual)).toEqual(
      INTERACTION_COPY["6.phantom.phantomSettlement1"],
    );
    expect(actual).toEqual(before);
    expect(context.progress.phantom.freed).toEqual([
      "phantomSettlement3",
      "phantomSettlement2",
      "phantomSettlement1",
    ]);
  });

  it("preserves legacy Phantom copy lookup when liberation facts are not supplied", () => {
    const actual = { ...panel, context: "phantom.phantomSettlement3" };
    expect(interactionCopy(6, actual)).toEqual(INTERACTION_COPY["6.phantom.phantomSettlement3"]);
    expect(interactionCopy({ galaxy: 6, progress: { stage: 0 } }, actual)).toEqual(
      INTERACTION_COPY["6.phantom.phantomSettlement3"],
    );
  });

  it("addresses Astra for flagship salvage while preserving each line and topic speaker", () => {
    const copy = interactionCopy(6, { ...panel, context: "phantom.flagshipSalvage" });
    expect(copy.party).toBe("Astra");
    expect(copy.lines.map(({ speaker }) => speaker)).toEqual(["Astra", "Ada"]);
    expect(copy.topics.map(({ lines }) => lines.map(({ speaker }) => speaker))).toEqual([
      ["Astra"],
      ["Astra"],
    ]);
    expect(interactionCopy(6, { ...panel, context: "phantom.aftermath" }).party).toBe(
      "Admiral Archie",
    );
  });
  it("leaves departure narration unattributed", () => {
    const copy = interactionCopy(3, {
      ...panel,
      context: "reunionDeparture",
      text: "The whale swims off.",
    });
    expect(copy.party).toBe("Marlo");
    expect(copy.lines[0]?.speaker).toBe("");
  });
  it("keeps the two existing family handover panels in order without replaying the exchange", () => {
    const first = interactionCopy(3, { ...panel, context: "holodiskLead" });
    const last = interactionCopy(3, { ...panel, context: "holodiskLeadSong" });
    expect(first.lines.length + last.lines.length).toBe(4);
    expect(first.lines[0]?.text).toBe(
      "You heard us when we needed help. Now we have a song for you.",
    );
    expect(last.lines[0]?.text).toContain("To a shining disk");
  });
  it("preserves authored item spans through renamed, sliced and conditional story copies", () => {
    const read = (galaxy: GalaxyNumber, context: string) =>
      interactionCopy(
        { galaxy, progress: { stage: 1 } },
        { choices: [{ id: "continue", label: "Continue" }], context, text: "", title: "Astra" },
      );
    const spans = (
      line: Pick<import("../data/conversations.ts").InteractionLine, "inlineText" | "text">,
    ) => {
      const decorated = line.inlineText;
      expect(typeof decorated).toBe("object");
      if (!decorated || typeof decorated === "string") {
        throw new Error("Expected authored dialogue spans");
      }
      expect(decorated.text).toBe(line.text);
      return decorated.icons.map(({ end, icon, start }) => [line.text.slice(start, end), icon]);
    };
    expect(spans(read(1, "salvager").lines[0]!)).toEqual([
      ["tool kit", "cargo"],
      ["spare parts", "cargo"],
    ]);
    expect(read(1, "grower").lines[0]!.inlineText).toBeUndefined();
    expect(spans(read(2, "hub").lines[2]!)).toEqual([["ore", "ore"]]);
    expect(read(3, "holodiskLead").lines.every((line) => !line.inlineText)).toBe(true);
    const song = read(3, "holodiskLeadSong");
    expect(spans(song.lines[0]!)).toEqual([["shining disk", "holodisk"]]);
    expect(song.lines[1]!.id).toBe("follow-song");
    expect(spans(read(4, "needle.collect").lines[0]!)).toEqual([["holodisk", "holodisk"]]);
    expect(
      spans(read(5, "andromeda:confession").lines.find(({ text }) => text.includes("shiny"))!),
    ).toEqual([["disk", "holodisk"]]);
    const parts = read(5, "andromeda:parts");
    expect(spans(parts.lines[1]!)).toEqual([["beacon parts", "cargo"]]);
    expect(spans(read(6, "phantom.flagshipSalvage").lines[0]!)).toEqual([["holodisk", "holodisk"]]);
    expect(
      spans(
        CONVERSATIONS.find(({ id }) => id === "chapter:phantom:flagshipSurrender")!.lines.at(-1)!,
      ),
    ).toEqual([["disk", "holodisk"]]);
  });
});
