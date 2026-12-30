import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { isStoryCall, STORY_CALLS, storyCallCopy } from "../data/storyCalls.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import { awaitStoryCall } from "../testing/storyCalls.ts";
import { GameModel } from "./game/gameModel.ts";
import { storyCallPanel } from "./game/storyCalls.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const RIVET = "call:rivet:multiLaser";

/** Sunflower with Rivet's call to come, away from the Growers. */
function called(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.dialogue = null;
  model.state.progress[1].introduced = true;
  model.state.rivetGift = "multiLaser";
  model.state.flight!.objects = [];
  return model;
}
/** Flies on, in danger from an enemy shot held beside Ada or out of it. */
function fly(model: GameModel, seconds: number, danger = false): void {
  const flight = model.state.flight!;
  const { x, y } = flight.player;
  const shot = {
    damage: 1,
    enemy: true,
    hitIds: [],
    id: "held",
    life: 60,
    piercing: false,
    velocity: { x: 0, y: 0 },
    x,
    y: y + 300,
  };
  flight.shots = danger ? [shot] : [];
  for (let step = 0; step < Math.round(seconds / 0.05); step++) {
    model.step(0.05, idle);
    expect(model.inDanger).toBe(danger);
  }
}

it("opens a call after the calm time out of danger, with no other page open", () => {
  expect(STORY_CALLS).toEqual({ calmSeconds: 1, guardSeconds: 0.5 });
  const model = called();
  fly(model, 2, true);
  expect(model.state.dialogue).toBeNull();
  fly(model, 0.8);
  expect(model.state.dialogue).toBeNull();
  // Danger starts the wait again.
  fly(model, 0.1, true);
  fly(model, 0.8);
  expect(model.state.dialogue).toBeNull();
  fly(model, 0.4);
  expect(model.state.dialogue).toMatchObject({ context: RIVET, page: 0 });
});

it("pauses flight, cannot be closed, and continues on its page", () => {
  const model = called();
  expect(awaitStoryCall(model)).toBe(RIVET);
  const { time } = model.state.flight!;
  fly(model, 1);
  expect(model.state.flight!.time).toBe(time);
  model.closeInteraction();
  expect(model.state.dialogue?.context).toBe(RIVET);
  model.turnCallPage(1);
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.dialogue).toMatchObject({ context: RIVET, page: 1 });
  expect(resumed.state.rivetGift).toBe("multiLaser");
  resumed.converse("continue");
  expect(resumed.state.rivetGift).toBe(true);
  expect(awaitStoryCall(resumed)).toBeNull();
});

it("rejects a saved call whose page is malformed", () => {
  const model = called();
  awaitStoryCall(model);
  const save = model.saveDocument();
  expect(restoreSave(save)).not.toBeNull();
  for (const page of [-1, 0.5, "1"]) {
    expect(restoreSave({ ...save, dialogue: { ...save.dialogue, page } })).toBeNull();
  }
});

it.each([
  "call:battleAllies",
  "call:battleAlone",
  "call:claimFarewell",
  "call:claimFarewell:pip",
  "call:flagshipAttack",
  "call:flagshipSurrender",
  "call:rivet:ammo",
  "call:rivet:ammo:growers",
  "call:rivet:multiLaser",
  "call:rivet:multiLaser:growers",
])("%s says Gameplay's lines", (call) => {
  if (!isStoryCall(call)) {
    throw new Error(`${call} is no story call`);
  }
  const document = ["player-copy.md", "rules.md"]
    .map((file) => gameplayDoc(file))
    .join("\n")
    .replaceAll(/\s+/gu, " ");
  const { lines, topics } = storyCallCopy(call);
  expect(topics).toEqual([]);
  for (const { text } of lines) {
    expect(document).toContain(text);
  }
  expect(storyCallPanel(call).choices).toEqual([
    {
      id: "continue",
      label: call === "call:flagshipSurrender" ? "Take the holodisk" : "Continue",
    },
  ]);
});
