import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import {
  calfAtHome,
  calfAtStone,
  WHIRLPOOL_FRIEND_STORY,
} from "../data/friendStories/whirlpool.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { calfReachesStone, stepCalfStory } from "../testing/calfStory.fixture.ts";
import { exploreAround } from "../testing/explored.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { awaitStoryCall } from "../testing/storyCalls.ts";
import { ensureDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";

const gap = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const story = (model: GameModel) => model.state.progress[3].friendStory;
const follower = (model: GameModel) => model.state.flight?.friend?.follower;
const heard = (model: GameModel, cue: string): boolean =>
  model.state.seenConversations.some((id) => id.startsWith("friend:3") && id.endsWith(cue));

/** Whirlpool with its chapter complete and Ada in Talk range of the family. */
function atFamily() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  const progress = model.state.progress[3];
  Object.assign(progress, {
    holodisk: true,
    introduced: true,
    questComplete: true,
    resolved: true,
    stage: 5,
  });
  progress.known = [...new Set([...progress.known, "family"])];
  model.startGalaxy(3);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const family = ensureDestination(CONTENT, "family", flight);
  exploreAround(progress, [family]);
  flight.player = { x: family.x, y: family.y };
  flight.velocity = { x: 0, y: 0 };
  return { family, flight, model };
}

function accepted() {
  const scene = atFamily();
  scene.model.interact();
  scene.model.converse("accept");
  scene.model.closeInteraction();
  return scene;
}

/** Flies Ada to the stone at half the calf's speed, until the calf rests beside it. */
function lead(model: GameModel): void {
  const { place } = story(model)!;
  let ada: Vec = { ...model.state.flight!.player };
  for (let step = 0; step < 3000 && story(model)!.step === 0; step++) {
    const left = gap(ada, place);
    const share = left > 70 ? Math.min(1, 5 / left) : 0;
    ada = { x: ada.x + (place.x - ada.x) * share, y: ada.y + (place.y - ada.y) * share };
    stepCalfStory(model, ada);
  }
}

describe("The calf's song", () => {
  it("leads the calf to the stone, talks, sees it off and ends on Marlo's call", () => {
    const { family, flight, model } = accepted();
    const { place } = story(model)!;
    expect(gap(family, place)).toBeGreaterThanOrEqual(3000 - 1);
    expect(gap(family, place)).toBeLessThanOrEqual(5000 + 1);
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(gap(follower(model)!, calfAtHome(family))).toBeLessThan(5);
    const pack = flight.objects.filter(({ enemy }) => enemy?.packId === "friend:3:0");
    expect(new Set(pack.map(({ enemy }) => enemy!.archetype))).toEqual(new Set(["swarm"]));
    const middle = { x: (family.x + place.x) / 2, y: (family.y + place.y) / 2 };
    for (const drone of pack) {
      expect(gap(drone, middle)).toBeLessThan(300);
    }

    lead(model);
    expect(story(model)!.step).toBe(1);
    expect(follower(model)).toMatchObject({ ...calfAtStone(place), velocity: { x: 0, y: 0 } });
    expect(heard(model, "followed")).toBe(true);
    expect(heard(model, "near")).toBe(true);

    const { stardust } = model.state.economy;
    model.state.dialogue = null;
    model.interact();
    expect(model.state.dialogue).toMatchObject({ context: "friend:3:talk:1", title: "Whale calf" });
    model.converse("continue");
    expect(story(model)!.step).toBe(2);
    let last = { ...follower(model)! };
    const ada = { ...flight.player };
    for (let step = 0; step < 400 && story(model)!.step === 2; step++) {
      stepCalfStory(model, ada);
      const calf = follower(model);
      if (calf) {
        expect(gap(calf, last)).toBeLessThan(20);
        last = { ...calf };
      }
    }
    expect(story(model)!.step).toBe(3);
    expect(gap(last, family)).toBeLessThan(gap(calfAtStone(place), family) - 200);

    const call = awaitStoryCall(model, () => {
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    });
    expect(call).toBe("friend:3:call:3");
    expect(model.state.economy.stardust).toBe(stardust);
    model.converse("continue");
    expect(model.state.economy.stardust).toBe(stardust + 140);
    expect(story(model)!.step).toBe(WHIRLPOOL_FRIEND_STORY.steps.length);
    expect(model.friendScene?.finished).toBe(true);
  });

  it("keeps the calf for Continue, and a new flight starts the step over at the family", () => {
    const { family, flight, model } = accepted();
    const away = { x: family.x + 900, y: family.y };
    flight.friend = {
      follower: { following: true, velocity: { x: 0, y: 0 }, ...away },
    };
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.flight?.friend?.follower).toMatchObject({ following: true, ...away });
    resumed.returnHome();
    resumed.startGalaxy(3);
    resumed.state.dialogue = null;
    expect(story(resumed)!.step).toBe(0);
    expect(resumed.state.flight!.friend).toBeUndefined();
    const target = () => resumed.map!.places.find(({ tracked }) => tracked === "story")?.id;
    resumed.trackQuest("friend:3");
    expect(target()).toBe("family");
    const again = ensureDestination(CONTENT, "family", resumed.state.flight!);
    stepCalfStory(resumed, { x: again.x + 400, y: again.y });
    expect(gap(follower(resumed)!, calfAtHome(again))).toBeLessThan(5);
    expect(follower(resumed)!.following).toBe(false);
    expect(target()).toBe("family");
    stepCalfStory(resumed, again);
    expect(follower(resumed)!.following).toBe(true);
    expect(target()).toBe("friend:3:craft");
  });

  it("points at a calf left on the way, and keeps the finished lead over a new flight", () => {
    const { family, model } = accepted();
    const stray = { x: family.x + 1000, y: family.y };
    model.state.flight!.friend = {
      follower: { following: false, velocity: { x: 0, y: 0 }, ...stray },
    };
    expect(model.friendPoint("friend:3:craft")).toMatchObject({ label: "Whale calf", ...stray });
    calfReachesStone(model);
    expect(story(model)!.step).toBe(1);
    model.returnHome();
    model.startGalaxy(3);
    model.state.dialogue = null;
    expect(story(model)!.step).toBe(1);
    expect(model.friendPoint("friend:3:craft")).toMatchObject(story(model)!.place);
  });

  it("refuses the talk while the other calf follows Ada", () => {
    const { flight, model } = accepted();
    calfReachesStone(model);
    model.state.dialogue = null;
    flight.calf = { following: true, velocity: { x: 0, y: 0 }, ...flight.player };
    model.interact();
    expect(model.state.dialogue).toBeNull();
    expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
    delete flight.calf;
    model.interact();
    expect(model.state.dialogue).toMatchObject({ context: "friend:3:talk:1" });
  });
});
