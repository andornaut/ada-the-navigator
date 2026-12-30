import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { readStory, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import type { StoryPage } from "./storybook.ts";

const summary = ({ action, background, choices, questions, speaker, text }: StoryPage) => [
  background,
  speaker ?? "",
  text,
  action ?? (choices ? choices.map(({ label }) => label) : "Next"),
  ...(questions ? [questions.map(({ label }) => label)] : []),
];

/** A first launch: Start, Grandma's garden and galaxy one's opening read with choice `choice`. */
function started(choice = 0): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  expect(model.screen).toBe("start");
  model.start();
  const garden = CONTENT.premise.gardenArrival.map(({ text }) => text);
  const arrival: string[] = [];
  while (model.storyView?.page.id !== "opening") {
    arrival.push(model.storyView!.page.text);
    model.storyNext();
  }
  expect(arrival).toEqual(garden);
  model.storyChoose(choice);
  // The choice's branch page, Grandma's farewell, then the story rejoins at the prologue.
  expect(model.storyView?.page.text).toBe(CONTENT.chapters[1]!.openingBranches[choice]);
  model.storyNext();
  expect(model.storyView?.page).toMatchObject({
    background: "grandmaGarden",
    speaker: "Grandma",
    text: CONTENT.premise.gardenFarewell.text,
  });
  model.storyNext();
  return model;
}

const questions = ["What's a holodisk?", "Can Penny come?", "How do I get home?"];

describe("prologue", () => {
  it("frames chapter one's first-launch opening with Grandma's garden", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    const pages: StoryPage[] = [];
    while (model.storyView?.page.background === "grandmaGarden") {
      pages.push(model.storyView.page);
      if (model.storyView.page.choices) {
        model.storyChoose(0);
      } else {
        model.storyNext();
      }
    }
    expect(pages.map(summary)).toEqual([
      [
        "grandmaGarden",
        "",
        "Ada is twelve. She loves maps, old atlases and finding the way to places nobody else " +
          "bothers to go.",
        "Next",
      ],
      [
        "grandmaGarden",
        "",
        "Every Saturday, she and her dog Penny walk to Grandma's house, where the garden grows a " +
          "little wilder each year.",
        "Next",
      ],
      [
        "grandmaGarden",
        "Grandma",
        "There's my navigator! Did you two take the long way again?",
        "Next",
      ],
      ["grandmaGarden", "Ada", "Penny found a shortcut. It was mostly mud.", "Next"],
      [
        "grandmaGarden",
        "",
        CONTENT.chapters[1]!.opening,
        CONTENT.chapters[1]!.openingChoices.map((label) => label),
      ],
      ["grandmaGarden", "", CONTENT.chapters[1]!.openingBranches[0], "Next"],
      [
        "grandmaGarden",
        "Grandma",
        "Come to the lot with me next time, love. I want the organizer to meet you.",
        "Next",
      ],
    ]);
    expect(model.storyView?.page.background).toBe("park");
  });

  it("moves from the park to Ada's room, then aboard, then galaxy selection", () => {
    const model = started();
    const pages = readStory(model);
    expect(pages.map(summary)).toEqual([
      [
        "park",
        "",
        "On the way home, Penny tugs Ada off the path and sniffs hard at the roots of an old tree.",
        "Next",
      ],
      [
        "park",
        "",
        "Penny digs. Something round glints in the dirt. Ada brushes it off. It's the smoothest rock she's ever found.",
        "Next",
      ],
      ["park", "Ada", "Good nose, Penny. Let's take it home.", "Next"],
      [
        "adaRoomUnpolished",
        "",
        "That evening, Ada polishes the rock at her desk. Under the dirt, thin lines appear, like " +
          "a map of somewhere far away.",
        "Next",
      ],
      ["adaRoomUnpolishedCats", "", "Gadget and Kiwi watch from the bed, tails twitching.", "Next"],
      [
        "adaRoom",
        "",
        "Ada traces a path with her finger. The line starts to glow. She lifts her finger. The light keeps going.",
        "Pick up the rock.",
      ],
      [
        "aboard",
        "",
        "Light swirls around Ada and Penny. A moment later, they're standing in the cockpit " +
          "of a tiny spaceship. Colors shimmer beyond its blue canopy.",
        "Next",
      ],
      [
        "aboard",
        "",
        "Penny thumps her tail and sniffs both seats as if she's been here before.",
        "Next",
      ],
      ["aboard", "Astra", "Hello. Please don't be afraid. I'm Astra.", "Next"],
      ["aboard", "Ada", "Who said that? Where are you?", "Next"],
      [
        "aboard",
        "Astra",
        "All around you. I'm the AI that runs this ship. So you're standing inside me, in a way.",
        "Next",
      ],
      ["aboard", "Astra", "And what's your name, explorer?", "Next"],
      ["aboard", "Ada", "Ada. And this is Penny.", "Next"],
      [
        "aboard",
        "Astra",
        "Hello, Ada. Hello, Penny. The rock you found is my beacon. It waits for someone who " +
          "loves to find the way.",
        "Next",
      ],
      ["aboard", "Ada", "Where are we?", "Next"],
      [
        "aboard",
        "Astra",
        "Between dimensions. While you're aboard, no time passes on Earth. Your family won't " +
          "even know you left.",
        "Next",
      ],
      [
        "aboard",
        "Astra",
        "I was built to explore and map new places. But my memory's damaged. Parts of it are " +
          "on holodisks scattered across the galaxies.",
        "Next",
      ],
      [
        "aboard",
        "Astra",
        "I can still jump, but I can't find my way alone. I need a navigator. Will you be mine?",
        "Next",
      ],
      ["aboard", "Ada", "A real navigator? In space?", "Next"],
      [
        "aboard",
        "Astra",
        "In space. You steer and I'll fly. You choose where we go and tell me what you see.",
        "Sit down",
        questions,
      ],
      ["aboard", "", "Ada sits in the pilot's chair and buckles Penny in beside her.", "Next"],
      [
        "aboard",
        "Astra",
        "You steer and aim. My shield will protect us. If it fails, I'll jump us straight back to Earth.",
        "Next",
      ],
      [
        "aboard",
        "Astra",
        "I remember one galaxy: Sunflower. There's a holodisk there somewhere. Quantum jump ready.",
        "Let's find your holodisk.",
      ],
    ]);
    // Seventeen pages aboard, standing and seated alike.
    expect(pages.filter(({ background }) => background === "aboard")).toHaveLength(17);
    expect(model.screen).toBe("selector");
    expect(model.galaxyMapSelection).toBe(1);
    expect(model.state.prologueSeen).toBe(true);
    expect(model.state.progress[1].opened).toBe(true);
    // The prologue is home; the first flight begins only with Jump.
    expect(model.state.started).toBe(false);
    expect(model.jump()).toBe(true);
    expect(model.state.started).toBe(true);
  });

  it("splits its opening across the park, the unpolished room and the glowing room", () => {
    const model = started();
    const earth = readStory(model)
      .filter(({ background }) => !background.startsWith("aboard"))
      .map(({ action, background }) => [background, action ?? "Next"]);
    expect(earth).toEqual([
      ["park", "Next"],
      ["park", "Next"],
      ["park", "Next"],
      ["adaRoomUnpolished", "Next"],
      ["adaRoomUnpolishedCats", "Next"],
      ["adaRoom", "Pick up the rock."],
    ]);
    // Every later Ada's-room page keeps the glowing room.
    model.leaveCockpit();
    expect(readStory(model).map(({ background }) => background)).toEqual([
      "adaRoom",
      "adaRoom",
      "aboard",
    ]);
  });

  it("keeps answered questions selectable with completion through Previous, Continue and replay", () => {
    const model = started();
    let parent = "";
    while (!model.storyView?.page.questions) {
      parent = model.storyView?.page.text ?? "";
      model.storyNext();
    }
    const hub = model.storyView.page.id;
    const answers: string[] = [];
    for (const index of [1, 0, 2]) {
      const remaining = model.storyView!.choices.map(({ label }) => label);
      model.storyChoose(index);
      answers.push(`${remaining[index]} ${model.storyView!.page.text}`);
      // Ada and Penny still stand while Astra answers.
      expect(model.storyView?.page).toMatchObject({ background: "aboard", speaker: "Astra" });
      model.storyNext();
      expect(model.storyView?.page.id).toBe(hub);
      expect(model.storyView?.choices.map(({ label }) => label)).toEqual(questions);
      expect(model.storyView?.choices[index]?.completed).toBe(true);
    }
    expect(answers).toEqual([
      "Can Penny come? Of course. There's a seat beside yours. Please strap her in.",
      "What's a holodisk? It holds part of my memory. Each disk you find shows me new places " +
        "to jump and helps me remember. I might even remember how I came to Earth.",
      "How do I get home? Ask me any time you're safe. I'll jump you back to the moment you left.",
    ]);
    for (let replay = 0; replay < 40; replay++) {
      model.storyChoose(0);
      model.storyNext();
    }
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.storyView?.page.id).toBe(hub);
    expect(resumed.storyView?.choices.every(({ completed }) => completed)).toBe(true);
    // Previous goes to the questions page's parent, never to an answer Ada left.
    resumed.storyPrevious();
    expect(resumed.storyView?.page.text).toBe(parent);
    expect(model.storyView?.page.action).toBe("Sit down");
    expect(model.state.prologueSeen).toBe(false);
    model.storyNext();
    expect(model.storyView?.page.text).toBe(
      "Ada sits in the pilot's chair and buckles Penny in beside her.",
    );
  });

  it("Skip reaches galaxy selection from every Next page after explicit story choices", () => {
    for (let at = 0; at < 30; at++) {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.start();
      for (let turn = 0; turn < at && model.screen === "story"; turn++) {
        if (model.storyView?.page.choices?.length) {
          model.storyChoose(0);
        } else {
          model.storyNext();
        }
      }
      if (model.screen !== "story") {
        break;
      }
      for (let decision = 0; model.screen === "story" && decision < 10; decision++) {
        model.storySkip();
        if (model.storyView?.page.choices?.length) {
          const before = model.save();
          model.storySkip();
          expect(model.save()).toBe(before);
          model.storyChoose(0);
        }
      }
      expect(model.screen, `Skip from page ${at}`).toBe("selector");
      expect(model.state.prologueSeen).toBe(true);
      model.leaveCockpit();
      expect(model.storyView?.page.id).toBe("room");
    }
  });

  it("is replaced by Ada's room with the rock and the boarding lines once seen", () => {
    const model = started();
    readStory(model);
    model.leaveCockpit();
    const pages = readStory(model);
    expect(pages.map(summary)).toEqual([
      ["adaRoom", "", "Penny thumps her tail. She looks ready to go again.", "Pick up the rock."],
      [
        "adaRoom",
        "",
        "Ada holds Penny close and lifts the rock. Its light spreads until she can't see the room.",
        "Next",
      ],
      ["aboard", "Astra", "Welcome aboard, Navigator.", "Next"],
    ]);
    expect(model.screen).toBe("selector");
  });
});

describe("prologue save flag", () => {
  it("round-trips", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    expect(restoreSave(model.save())?.prologueSeen).toBe(true);
  });

  it("rejects a malformed flag", () => {
    const state = JSON.parse(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).save()) as Record<
      string,
      unknown
    >;
    state.prologueSeen = "yes";
    expect(restoreSave(state)).toBeNull();
  });
});
