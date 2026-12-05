import { authoredDialogue } from "./authoredDialogue.ts";
import type { InteractionTopicReturn } from "./conversations.ts";
import type { DialogueText } from "./dialogueText.ts";
import { carriedItemName } from "./itemNames.ts";
import type { ChapterContent } from "./types.ts";

/** Andromeda's approved chapter, keyed by stable galaxy id 5. */
const BEACON_PARTS_DELIVERY = authoredDialogue(
  "Bring ",
  { icon: "cargo", text: "beacon parts" },
  " to the dark beacon.",
);

export const ANDROMEDA_CHAPTER: ChapterContent = {
  closing: [
    "Ada and Grandma replant every seedling together. 'Accidents happen,' Grandma says.",
    "'Telling the truth is the part that counts.' Ada feels light again.",
  ].join(" "),
  dialogue: {},
  name: "The Dark Beacon",
  objectives: [
    "Explore the galaxy.",
    "Find out why ships are getting lost.",
    "Talk with Pip.",
    "Follow Pip to the settlers’ station.",
    "Follow Pip to the outpost to pick up the beacon parts.",
    BEACON_PARTS_DELIVERY.text,
    "Take the holodisk from Pip.",
    "Go home to Earth when ready.",
  ],
  opening: [
    "At Grandma's house, Ada reaches past a tray of seedlings Grandma has been raising for the",
    "community garden. Her elbow catches it, and soil spills everywhere. Ada pushes the little",
    "pots back into place and says nothing.",
  ].join(" "),
  openingBranches: [
    [
      "Later, Grandma finds the spilled soil. 'I wonder what happened to my seedlings,' she says",
      "quietly. Ada's stomach twists.",
    ].join(" "),
    "It was an accident. But later, when Grandma finds the spilled soil and looks so puzzled and sad, " +
      "Ada knows that staying quiet isn't.",
  ],
  openingChoices: ["Hope nobody notices.", "Tell herself it was an accident."],
  resolution: [
    "Ada returns to the same moment, at Grandma's house. Grandma is still looking at the",
    "spilled soil. Ada takes a breath and tells her what really happened.",
  ].join(" "),
  resolutionBranches: [
    "'I'm sorry, Grandma. I knocked it over. Can I help you replant?' Grandma hands her a trowel.",
    "'I was scared you'd be upset,' Ada says. Grandma nods. 'I'd much rather know. Thank you for telling me.'",
  ],
  resolutionChoices: ["Say sorry, and offer to help.", "Explain why she stayed quiet."],
};

export interface AndromedaLine {
  readonly inlineText?: DialogueText;
  readonly id?: string;
  readonly speaker?: string;
  readonly text: string;
}

export interface AndromedaConversation {
  readonly party: string;
  readonly lines: readonly AndromedaLine[];
  readonly questions?: readonly {
    readonly id: string;
    readonly label: string;
    readonly returnTo: InteractionTopicReturn;
    readonly speaker?: string;
    readonly text: string;
  }[];
  readonly topicExit?: { readonly label: string; readonly target: string };
}

/** Optional questions never advance or gate the chapter. */
export const ANDROMEDA_CONVERSATIONS = {
  arrival: {
    lines: [
      { speaker: "Wick", text: "A traveler! Be careful. One of our guide beacons has gone dark." },
      {
        id: "ships",
        speaker: "Wick",
        text: "They keep getting lost. It must be Archie's drones. Everyone is scared to fly.",
      },
      {
        speaker: "Wick",
        text: "Without the beacons, the bright spiral is easy to get lost in.",
      },
      { speaker: "Ada", text: "I'll look at the beacon." },
    ],
    party: "Wick",
    questions: [
      {
        id: "beacon-purpose",
        label: "What do beacons do?",
        returnTo: "topics",
        speaker: "Wick",
        text: "They guide ships between the settlements.",
      },
    ],
    topicExit: { label: "What's happening to the ships?", target: "ships" },
  },
  confession: {
    lines: [
      { speaker: "Ada", text: "Pip, did you see the dent in the beacon?" },
      {
        id: "pip-confesses",
        speaker: "Pip",
        text: "You saw the dent? It was me. I was late, I flew too fast, and I clipped it.",
      },
      { speaker: "Ada", text: "Have you told anyone?" },
      { speaker: "Pip", text: "I've been too scared to tell anyone." },
      {
        speaker: "Pip",
        ...authoredDialogue(
          "There's something else. I found this ",
          { icon: "holodisk", text: "disk" },
          " floating by the beacon. It's so strange and shiny. I kept it.",
        ),
      },
      {
        speaker: "Ada",
        text: "I won't tell on you, Pip. But I'll come with you while you tell them.",
      },
    ],
    party: "Pip",
    questions: [
      {
        id: "pip-cargo",
        label: "What do you carry?",
        returnTo: "topics",
        speaker: "Pip",
        text: "Mail between the settlements. I'm good at it, mostly. I just hurry.",
      },
      {
        id: "pip-company",
        label: "Will you come with me?",
        returnTo: "topics",
        speaker: "Pip",
        text: "Yes. I'll tell them what happened.",
      },
    ],
    topicExit: { label: "Hear Pip’s account", target: "pip-confesses" },
  },
  dent: {
    lines: [
      {
        speaker: "Ada",
        text: "This beacon isn't shot. It's dented, like something bumped into it.",
      },
    ],
    party: "Astra",
  },
  holodisk: {
    lines: [
      { speaker: "Pip", text: "This belongs to your ship, doesn't it?" },
      { id: "astra-memory", speaker: "Ada", text: "Yes. It's part of Astra's memory." },
      { speaker: "Pip", text: "I should have given it back right away. Here." },
      { speaker: "Ada", text: "Thank you, Pip." },
    ],
    party: "Pip",
    questions: [
      {
        id: "disk-location",
        label: "Where did you find it?",
        returnTo: "topics",
        speaker: "Pip",
        text: "Floating by the beacon.",
      },
      {
        id: "kept-disk",
        label: "Why did you keep it?",
        returnTo: "topics",
        speaker: "Pip",
        text: "It was so strange and shiny. I should have given it back.",
      },
    ],
    topicExit: { label: "Tell Pip about Astra’s memory", target: "astra-memory" },
  },
  ownsUp: {
    lines: [
      { speaker: "Pip", text: "I clipped the beacon. I was flying too fast." },
      {
        id: "wick-responds",
        speaker: "Wick",
        text: "So it wasn't the drones at all. Thank you for telling us, Pip.",
      },
      { speaker: "Wick", text: "Now, who can help us fix it?" },
      {
        speaker: "Pip",
        ...authoredDialogue(
          "I can help! ",
          { icon: "cargo", text: "Spare beacon parts" },
          " are kept at the settlement. Let's go get them.",
        ),
      },
    ],
    party: "Wick",
    questions: [
      {
        id: "parts-location",
        label: "Where are the parts?",
        returnTo: "topics",
        speaker: "Pip",
        text: "At the settlement. Come with me.",
      },
      {
        id: "beacon-damage",
        label: "What needs fixing?",
        returnTo: "topics",
        speaker: "Wick",
        text: "The dark guide beacon. Ships need its light.",
      },
    ],
    topicExit: { label: "Talk about fixing the beacon", target: "wick-responds" },
  },
  parts: {
    lines: [
      authoredDialogue({ icon: "cargo", text: carriedItemName("beacon parts") }),
      BEACON_PARTS_DELIVERY,
    ],
    party: "Astra",
  },
  repaired: {
    lines: [
      {
        speaker: "Ada",
        ...authoredDialogue("We brought the ", { icon: "cargo", text: "beacon parts" }, "."),
      },
      { id: "fix-beacon", speaker: "Pip", text: "Let's fix the beacon." },
      { speaker: "Wick", text: "There. The beacon is lit again, and ships can find their way." },
      { speaker: "Ada", text: "I can see its light!" },
    ],
    party: "Wick",
    questions: [
      {
        id: "restored-travel",
        label: "Can ships travel now?",
        returnTo: "topics",
        speaker: "Wick",
        text: "Yes. The beacon can guide them again.",
      },
      {
        id: "repaired-damage",
        label: "What was damaged?",
        returnTo: "topics",
        speaker: "Wick",
        text: "The beacon Pip clipped. The parts have repaired it.",
      },
    ],
    topicExit: { label: "Fix the beacon", target: "fix-beacon" },
  },
} as const satisfies Readonly<Record<string, AndromedaConversation>>;

/** Pip can explain the damage before Ada inspects it. */
export const ANDROMEDA_CONFESSION_WITHOUT_INSPECTION: readonly AndromedaLine[] = [
  { speaker: "Ada", text: "Pip, do you know what happened to the beacon?" },
  {
    id: "pip-confesses",
    speaker: "Pip",
    text: "It was me. I was late, I flew too fast, and I clipped it.",
  },
];

export type AndromedaConversationId = keyof typeof ANDROMEDA_CONVERSATIONS;

/** Stable story-role ids; stations retain their real seeded station ids. */
export const ANDROMEDA_LANE_COURIER = {
  id: "andromeda:lane-courier",
  line: { speaker: "pip", text: "Look. They're using the lane again." },
  sighting: "andromeda:lane-courier:sighted",
} as const;

/** Pip's answer to an explicit Use at him with no conversation due, on each follow leg's stage. */
export const ANDROMEDA_PIP_USE_LINES = {
  3: { speaker: "pip", text: "This way! I'll fly slow this time, promise." },
  4: { speaker: "pip", text: "The parts are at the settlement. Stay close!" },
  5: { speaker: "pip", text: "The beacon's this way. Let's fix it." },
} as const;

export const ANDROMEDA_PLACES = {
  beacon: "darkBeacon",
  pip: "pip",
  settlement: "settlement",
} as const;

/** The model and full-card renderer share the same approved conditional conversation. */
export function andromedaConversation(
  progress: { readonly stage: number },
  id: AndromedaConversationId,
): AndromedaConversation {
  if (id === "repaired" && progress.stage === 6) {
    const { lines, party, questions } = ANDROMEDA_CONVERSATIONS.repaired;
    return { lines: lines.slice(2), party, questions };
  }
  const entry = ANDROMEDA_CONVERSATIONS[id];
  return id === "confession" && progress.stage === 1
    ? { ...entry, lines: [...ANDROMEDA_CONFESSION_WITHOUT_INSPECTION, ...entry.lines.slice(2)] }
    : entry;
}
