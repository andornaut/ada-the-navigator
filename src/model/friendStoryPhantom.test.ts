import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import {
  acceptAdmiralsBall,
  besideBall,
  besideDollops,
  DOLLOPS,
  flyTo,
  phantomAfterChapter,
  takeBall,
} from "../testing/phantomFriendStory.fixture.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { spawnChapterEnemy } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";

const QUEST = "friend:6";
const POINT = "friend:6:craft";

function phantom(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  phantomAfterChapter(model);
  return model;
}
/** The open card, read afresh past the narrowing of a cleared one. */
const open = (model: GameModel) => model.state.dialogue?.context;
const story = (model: GameModel) => model.state.progress[6].friendStory;
const marked = (model: GameModel) =>
  model.targetMarkers(GAME_AREA, { readOnly: true }).some(({ id }) => id === POINT);

describe("The Admiral's ball", () => {
  it("goes from Dollop's offer through the search to Archie's talk, over Continue", () => {
    let model = phantom();
    acceptAdmiralsBall(model);
    const flight = model.state.flight!;
    const place = story(model)!.place;
    expect(place).toEqual(flight.phantom!.waypoint);
    expect(model.trackedQuest).toBe(QUEST);
    expect(model.map!.friendArea).toEqual({ radius: 900, ...place });
    expect(marked(model)).toBe(true);
    expect(model.friendGlint).toBeUndefined();

    flyTo(model, place);
    expect(marked(model)).toBe(true);
    expect(model.jobScenery.friendArea).toEqual({ radius: 900, ...place });
    besideBall(model);
    const spot = { ...model.friendGlint! };
    expect(model.jobScenery.glint).toEqual({ id: POINT, ...spot });
    model = relaunch(CONTENT, model.save());
    expect(story(model)!.step).toBe(0);
    flyTo(model, spot);
    expect(model.flightEvents).toContainEqual(
      expect.objectContaining({ lostItem: true, squeak: true, type: "collected" }),
    );
    expect(story(model)!.step).toBe(1);
    expect(model.friendGlint).toBeUndefined();
    expect(marked(model)).toBe(false);
    expect(model.map!.friendArea).toBeUndefined();

    model = relaunch(CONTENT, model.save());
    expect(model.aboard).toEqual({ kind: "carrying", name: "Red ball" });
    besideDollops(model);
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(open(model)).toBe("friend:6:talk:1");
    const { stardust } = model.state.economy;
    model.converse("continue");
    model.closeInteraction();
    expect(model.state.economy.stardust).toBe(stardust + 300);
    expect(model.friendScene).toMatchObject({ finished: true });
    expect(model.aboard).toBeNull();
    expect(relaunch(CONTENT, model.save()).state.economy.stardust).toBe(stardust + 300);
  });

  it("says Ada's line once the ball is aboard", () => {
    const model = phantom();
    acceptAdmiralsBall(model);
    besideBall(model);
    takeBall(model);
    const said = new Set<string | undefined>();
    for (let time = 0; time < 60; time += 1) {
      flyTo(model, model.state.flight!.player);
      model.step(1, { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false });
      said.add(model.conversation?.text);
      model.dismissConversation();
      model.dismissNotice();
    }
    expect(said).toContain("Got it! Penny, give it back. It isn't ours.");
  });

  it("refuses the talk while another task's craft is with Ada", () => {
    const model = phantom();
    acceptAdmiralsBall(model);
    story(model)!.step = 1;
    besideDollops(model);
    model.state.flight!.tow = { ...model.state.flight!.player };
    model.interact();
    expect(open(model)).toBeUndefined();
    expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
  });

  it("is due only once the flagship has flown out of view", () => {
    const model = phantom();
    const flight = model.state.flight!;
    const settlement = besideDollops(model);
    spawnChapterEnemy(CONTENT, "capital", PHANTOM_FLAGSHIP, settlement, flight);
    model.interact();
    expect(open(model)).not.toBe("friend:6:offer");
    model.state.dialogue = null;
    flight.objects = flight.objects.filter(({ id }) => id !== PHANTOM_FLAGSHIP);
    model.interact();
    expect(open(model)).toBe("friend:6:offer");
    expect(flight.objects.some(({ id }) => id === DOLLOPS)).toBe(true);
  });
});
