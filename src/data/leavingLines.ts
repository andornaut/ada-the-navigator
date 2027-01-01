import { ANDROMEDA_PLACES } from "./andromeda.ts";
import type { ConversationLine } from "./conversations.ts";
import type { GalaxyNumber } from "./types.ts";

/** gameplay/quests.md "Leaving lines". */
export const LEAVING_TUNING = { delaySeconds: 0.5, maxLines: 2 } as const;

/** What a visit's optional actions say in flight (gameplay/player-copy.md "Leaving lines"). */
export const LEAVING_LINES = {
  contract: {
    speaker: "astra",
    text: "The hub took our {amount} ore. That contract's done.",
  },
  jobAccepted: { speaker: "astra", text: "We've got a new job: {title}." },
  jobDropped: {
    speaker: "astra",
    text: "We've dropped that job. It's still on the board if we want it.",
  },
  jobDroppedNoBoard: { speaker: "astra", text: "We've dropped that job." },
  oreEnough: {
    speaker: "astra",
    text: "We gave the hub {amount} ore. That's enough for now!",
  },
  oreMore: {
    speaker: "astra",
    text: "We gave the hub {amount} ore. We need {left} more.",
  },
} as const satisfies Record<string, ConversationLine>;

const ada = (text: string, sendsTo?: string): ConversationLine => ({
  speaker: "ada",
  text,
  ...(sendsTo ? { sendsTo } : {}),
});

/** Each galaxy's own story lines: its first talk's, and those of the stages a talk reaches. */
export const LEAVING_STORY_LINES: Partial<
  Record<
    GalaxyNumber,
    {
      readonly begun?: ConversationLine;
      /** A stage's line in place of its own while the galaxy's captain is due. */
      readonly captain?: Readonly<Record<number, ConversationLine>>;
      readonly stages?: Readonly<Record<number, ConversationLine>>;
    }
  >
> = {
  1: {
    begun: ada("We've got the growers' food. Let's take it to the workshop.", "workshop"),
    stages: {
      2: ada("The food's delivered, and we've got a tool kit for the salvagers.", "salvagers"),
      3: ada("They've got their tools. Now these spare parts go to the workshop.", "workshop"),
    },
  },
  2: {
    begun: ada("The hub needs ore. Let's find an ore field."),
    captain: { 4: ada("Opal's coming too! Now for that carrier.") },
    stages: {
      3: ada("Mica wants company flying in. Let's ask the others.", "visitors"),
      4: ada("Opal's coming too! Let's head back to the hub.", "hub"),
    },
  },
  3: {
    begun: ada("Marlo's stuck! Let's shoot those rocks."),
    stages: {
      3: ada("Marlo's looking for his family. Let's help find them."),
      4: ada("We found them! Let's tell Marlo where they are.", "whale"),
    },
  },
  4: { begun: ada("Two rings to practice on. One at a time.") },
  5: {
    stages: {
      3: ada("Pip's going to tell them. Let's stay with him."),
      4: ada("Two ships are still lost out there. Let's find them."),
      5: ada("We've got the parts. Let's go and fix that beacon.", ANDROMEDA_PLACES.beacon),
    },
  },
};
