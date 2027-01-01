import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { NEEDLE_FRIEND_STORY } from "../data/friendStories/needle.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import {
  acceptReed,
  besideElderLoom,
  bobbinOf,
  calmStep,
  finishNeedleChapter,
  leadReed,
  leadToTalk,
  talkToReed,
  waitFor,
} from "../testing/reedStory.fixture.ts";
import { friendBobbinRings } from "./friendStories/reed.ts";
import { GameModel } from "./game/gameModel.ts";

const CUES = ["friend:4:0:ring0", "friend:4:0:ring1", "friend:4:2:bump"];

function finished(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2, 3, 4] });
  model.startGalaxy(4);
  model.state.dialogue = null;
  finishNeedleChapter(model);
  return model;
}

const story = (model: GameModel) => model.state.progress[4].friendStory!;
const reed = (model: GameModel) => model.state.flight!.friend!.follower!;
const rings = (model: GameModel) => friendBobbinRings(model.state.progress[4], model.state.flight!);
const heard = (model: GameModel) => CUES.filter((id) => model.state.seenConversations.includes(id));

describe("Reed's last ring", () => {
  it("goes from the offer to the last call, with the Bobbin dark only in between", () => {
    const model = finished();
    expect(rings(model)).toBeNull();
    besideElderLoom(model);
    model.interact();
    expect(model.state.dialogue?.context).toBe("friend:4:offer");
    model.converse("accept");
    model.closeInteraction();
    calmStep(model);
    expect(rings(model)).toEqual({ lit: 0, next: true });
    const [flag] = bobbinOf(model).path;
    expect(reed(model)).toMatchObject({ following: false, x: flag!.x, y: flag!.y });

    leadToTalk(model);
    expect(story(model).step).toBe(1);
    expect(heard(model)).toEqual(CUES.slice(0, 2));
    expect(rings(model)?.lit).toBe(2);
    expect(model.contextAction).toBe("talk");
    talkToReed(model);
    expect(story(model).step).toBe(2);
    expect(model.map!.places.find(({ id }) => id === "friend:4:craft")).toMatchObject({
      label: "Reed",
      symbol: "person",
    });

    let farthest = 0;
    let last = { ...reed(model) };
    let across = Infinity;
    const { point, tangent } = bobbinOf(model).gates[2]!;
    const seconds = waitFor(model, () => {
      const now = model.state.flight!.friend?.follower;
      if (now) {
        farthest = Math.max(farthest, Math.hypot(now.x - last.x, now.y - last.y));
        last = { ...now };
        const off = { x: now.x - point.x, y: now.y - point.y };
        if (Math.abs(off.x * tangent.x + off.y * tangent.y) < 8) {
          across = Math.abs(off.y * tangent.x - off.x * tangent.y);
        }
      }
      return story(model).step > 2;
    });
    expect(seconds).toBeLessThanOrEqual(15);
    // Reed goes through the middle in the end.
    expect(across).toBeLessThan(12);
    // No step moves Reed farther than they can fly in it.
    expect(farthest).toBeLessThan(15);
    expect(heard(model)).toEqual(CUES);
    expect(rings(model)).toBeNull();
    expect(model.state.progress[4].needle?.bobbinLit).toBe(3);

    const { stardust } = model.state.economy;
    waitFor(model, () => model.state.dialogue !== null);
    expect(model.state.dialogue?.context).toBe("friend:4:call:3");
    model.converse("continue");
    expect(story(model).step).toBe(NEEDLE_FRIEND_STORY.steps.length);
    expect(model.state.economy.stardust).toBe(stardust + 180);
  });

  it("keeps Reed's place over Continue, and starts the step again in a new flight", () => {
    const model = finished();
    acceptReed(model);
    leadReed(model, () => model.state.flight!.friend?.count === 1);
    const saved = relaunch(CONTENT, model.save());
    expect(saved.state.flight!.friend).toEqual(model.state.flight!.friend);
    expect(saved.state.flight!.friend?.count).toBe(1);

    model.returnHome();
    model.startGalaxy(4);
    model.state.dialogue = null;
    calmStep(model);
    expect(story(model).step).toBe(0);
    expect(rings(model)?.lit).toBe(0);
    const [flag] = bobbinOf(model).path;
    expect(reed(model)).toMatchObject({ x: flag!.x, y: flag!.y });
  });

  /** Ada flies far off, and Reed comes to rest. */
  function restsWhileAway(model: GameModel): void {
    const away = { x: reed(model).x + 3000, y: reed(model).y };
    for (let step = 0; step < 60; step++) {
      calmStep(model, away);
    }
    const { x, y } = reed(model);
    calmStep(model, away);
    expect(Math.hypot(reed(model).x - x, reed(model).y - y)).toBeLessThan(0.5);
  }

  it("holds Reed on the way while Ada is away", () => {
    const model = finished();
    acceptReed(model);
    leadReed(model, () => model.state.flight!.friend?.count === 1);
    restsWhileAway(model);
    expect(reed(model).following).toBe(false);
  });

  it("holds Reed at the last ring while Ada is away, and keeps the flight on Continue", () => {
    const model = finished();
    acceptReed(model);
    leadToTalk(model);
    talkToReed(model);
    const back = { ...model.state.flight!.player };
    calmStep(model);
    restsWhileAway(model);
    expect(story(model).step).toBe(2);
    calmStep(model, back);
    waitFor(model, () => model.state.flight!.friend?.count === 4);
    expect(relaunch(CONTENT, model.save()).state.flight!.friend).toEqual(
      model.state.flight!.friend,
    );
    waitFor(model, () => story(model).step > 2);
    expect(story(model).step).toBe(3);
  });

  it.each([0, 45, 90, 135, 180, 225, 270, 315])(
    "clears the last ring while Ada stays where she talked to Reed, at %i degrees",
    (degrees) => {
      const model = finished();
      acceptReed(model);
      leadToTalk(model);
      const { x, y } = reed(model);
      const turn = (degrees * Math.PI) / 180;
      calmStep(model, { x: x + Math.cos(turn) * 140, y: y + Math.sin(turn) * 140 });
      expect(model.contextAction).toBe("talk");
      talkToReed(model);
      waitFor(model, () => story(model).step > 2, 15);
      expect(story(model).step).toBe(3);
    },
  );

  it("does not come due in a save without the Bobbin", () => {
    const model = finished();
    delete model.state.progress[4].requiredSites?.needleBobbin;
    besideElderLoom(model);
    model.interact();
    expect(model.state.dialogue?.context).not.toBe("friend:4:offer");
  });
});
