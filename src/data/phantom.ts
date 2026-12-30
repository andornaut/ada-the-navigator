import { authoredDialogue } from "./authoredDialogue.ts";
import type {
  ConversationLine,
  InteractionCopy,
  InteractionTopicReturn,
  Mood,
} from "./conversations.ts";
import type { DialogueText } from "./dialogueText.ts";
import { PREMISE } from "./premiseCopy.ts";
import type { ChapterContent, PremiseLine } from "./types.ts";
export const PHANTOM_DESTINATIONS = [
  "phantomSettlement1",
  "phantomSettlement2",
  "phantomSettlement3",
] as const;
export const PHANTOM_FLAGSHIP = "phantomFlagship";
export const PHANTOM_SURRENDER_CHATTER = ["flagshipStandDown", "flagshipSurrender"] as const;
const PHANTOM_MEMORY_CHATTER = ["flagshipMemory", "flagshipMemoryEnding"] as const;
export const PHANTOM_FINALE_CHATTER = [
  ...PHANTOM_SURRENDER_CHATTER,
  ...PHANTOM_MEMORY_CHATTER,
] as const;
export const PHANTOM_TUNING = {
  allies: 8,
  // Fixed ally acceleration times by level, not derived from Ada's engine levels.
  allyAccelerationSeconds: { base: 0.36, levels: [0.36 * 0.9, 0.36 * 0.8] },
  // Shares of an enemy's damage and of Ada's fire rate and reach for the same weapon and level.
  allyDamage: 0.5,
  allyFireRate: 0.3,
  allyReach: 0.75,
  // An ally fights only targets within this distance of Ada.
  allyRoam: 700,
  battleReach: 1500,
  blockadeReach: 600,
  encountersPerWave: 2,
  flagshipDistance: 6000,
  legacySalvageStardust: 50,
  // A saved wreck may carry the bare flagship ID and retain its original payout.
  legacyWreckStardust: 44,
  salvageStardust: 100,
  songNurseryScale: 1.5,
  songRadius: 300,
  songSpeed: 0.75,
  waves: 3,
} as const;

/** How an ally with nothing to fight flies round Ada: world units, seconds and radians. */
export interface AllyPath {
  readonly circleSeconds: number;
  /** Its nearest and farthest from her. */
  readonly distance: readonly [number, number];
  /** The slow and the quick wave of its distance. */
  readonly distanceSeconds: readonly [number, number];
  /** How far it runs ahead of an even circle or falls behind it, and the waves of that. */
  readonly sway: number;
  readonly swaySeconds: readonly [number, number];
}
export const ALLY_PATHS = {
  /** The distance range of every path while an ally talks. */
  closeDistance: [130, 190],
  /** A wandering ally's lag: it nears its place over `easeSeconds`, at a share of Ada's velocity. */
  lag: { easeSeconds: 1.2, share: 0.4 },
  /** An ally steers away from a craft whose drawn hull is nearer to its own than `distance`. */
  spacing: { distance: 60, push: 3 },
  wander: {
    circleSeconds: 70,
    distance: [110, 450],
    distanceSeconds: [31, 13],
    sway: 0.6,
    swaySeconds: [23, 11],
  },
  whale: {
    circleSeconds: 26,
    distance: [130, 250],
    distanceSeconds: [19, 11],
    sway: 0.4,
    swaySeconds: [17, 7],
  },
  /** A whale's top speed, as a share of Ada's. */
  whaleSpeed: 1.3,
} as const satisfies { wander: AllyPath; whale: AllyPath } & Record<string, unknown>;
export const PHANTOM_CHAPTER: ChapterContent = {
  closing:
    "Nobody remembers the schedule. Everyone remembers the rain. That night, Ada tells " +
    "Astra, 'Not one thing went the way I planned. I had the best day.'",
  dialogue: {},
  earthTitle: "The Garden Party",
  name: "The Garden Party",
  nextSteps: [
    "Explore",
    "Break the blockades",
    "Find the Blurbs",
    "Fly to the flagship",
    "Fight the flagship",
    "Get the holodisk",
    "Head home",
  ],
  objectives: [
    "Explore the galaxy",
    "Break the drone blockades",
    "Talk with the freed Blurbs",
    "Fly to Archie's flagship",
    "Force Archie’s flagship to surrender",
    "Receive the last holodisk from Archie",
    "Go home to Earth when ready",
  ],
  opening:
    "Ada wants to thank everyone who helped her this year: Grandma, Sam, her friends, Mom " +
    "and Dad. She plans a party at the community garden, with a list for every minute.",
  openingBranches: [
    "Ada writes a schedule: games at three, cake at four, thank-yous at five. If " +
      "everything goes to plan, it will be perfect.",
    "Ada asks everyone to bring one thing. Then she writes it all down anyway, just to be sure nothing goes wrong.",
  ],
  openingChoices: ["Plan every last detail.", "Ask everyone to bring something."],
  openingClue: "Someone's trapped behind violet smoke. Follow the smoke to where it's thickest.",
  resolution:
    "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She watches the ink run.",
  resolutionBranches: [
    "Ada tries to move the games into the shed. They won't fit. Grandma laughs and " +
      "hands her an umbrella. 'Come under here, love. We'll think of something.'",
    "Ada laughs and drops the soggy list. Sam starts a puddle race, and Dad shields the cake under his coat.",
  ],
  resolutionChoices: ["Try to save the plan.", "Let the plan go."],
};
export const PHANTOM_RESOLUTION_REJOIN: readonly PremiseLine[] = [
  {
    text: "Everyone crowds together. Mom passes the cake. Penny shakes water all over them. Nobody minds.",
  },
];
export const PHANTOM_CLOSING: readonly PremiseLine[] = [
  {
    speaker: "astra",
    text: "I'm whole now, Ada. I could fly anywhere. I'd like to keep flying with you.",
  },
  { speaker: "ada", text: "Always." },
];
export interface PhantomLine extends Required<PremiseLine> {
  readonly id?: string;
  readonly inlineText?: DialogueText;
  readonly mood?: Mood;
}
export interface PhantomCopy {
  readonly lines: readonly PhantomLine[];
  readonly topicExit?: InteractionCopy["topicExit"];
  readonly topics?: readonly {
    id: string;
    lines: readonly PhantomLine[];
    question: string;
    returnTo: InteractionTopicReturn;
  }[];
}
const line = (speaker: string, text: string, mood?: Mood): PhantomLine => ({
  speaker,
  text,
  ...(mood ? { mood } : {}),
});
const PHANTOM_FIRST_HARDPOINT_LINE = {
  speaker: "astra",
  text: "One hardpoint down. Keep aiming for the glowing parts.",
} as const satisfies ConversationLine;

const flagshipMemory = PREMISE.holodisk.memories[5]!;
const memorySentenceEnd = flagshipMemory.lastIndexOf(". ") + 1;

/** How Pip and Marlo, who always come, end the arrival of Ada's allies. */
const STORY_FRIENDS_ARRIVE = [
  line("pip", "We came as fast as we could! Well, as fast as was safe."),
  line("marlo", "You cleared the way for me, Ada. Now let us help you."),
];

export const PHANTOM_COPY: Readonly<Record<string, PhantomCopy>> = {
  aftermath: {
    lines: [
      line("ada", "Astra, show him your map."),
      {
        ...line(
          "astra",
          "All six disks, Admiral. See those galaxies? There are more beyond them, and more beyond those.",
        ),
        id: "show-map",
      },
      line("archie", "It just keeps going... No one could control all that."),
      line("ada", "You don't have to. Why not start by helping the people here?"),
      line("archie", "The Blurbs' docks. My blockades cracked them. I'll start there."),
    ],
    topicExit: { label: "Show the Admiral the map", target: "show-map" },
    topics: [
      {
        id: "map-contents",
        lines: [
          line("astra", "Every coordinate I recovered, and routes far beyond these galaxies."),
        ],
        question: "What's on the map?",
        returnTo: "topics",
      },
      {
        id: "docks-repair",
        lines: [line("archie", "The Blurbs' docks. My blockades cracked them.")],
        question: "Where will you start?",
        returnTo: "topics",
      },
    ],
  },
  battleAllies: {
    lines: [
      line("astra", "That's his flagship. And Ada, look."),
      line("ada", "Everyone came!", "happy"),
      ...STORY_FRIENDS_ARRIVE,
    ],
  },
  /** With only Marlo and Pip. Saved flights hold this id. */
  battleAlone: {
    lines: [
      line("astra", "That's his flagship. And Ada, look."),
      line("ada", "Marlo! Pip! You came!", "happy"),
      ...STORY_FRIENDS_ARRIVE,
    ],
  },
  flagshipAttack: {
    lines: [
      line("archie", "Astra. Come home, and bring my disks. No one needs to get hurt."),
      line("astra", "Then call off your drones. I'm staying with Ada."),
    ],
  },
  flagshipDisabled: { lines: [line("archie", "Enough! Take it. Take the last disk.")] },
  flagshipHardpoint: { lines: [PHANTOM_FIRST_HARDPOINT_LINE] },
  flagshipMemory: { lines: [line("astra", flagshipMemory.slice(0, memorySentenceEnd))] },
  flagshipMemoryEnding: {
    lines: [line("astra", flagshipMemory.slice(memorySentenceEnd + 1))],
  },
  flagshipSalvage: {
    lines: [
      {
        speaker: "astra",
        ...authoredDialogue(
          "The last ",
          { icon: "holodisk", text: "holodisk" },
          " is here. I can bring it aboard.",
        ),
      },
      { ...line("ada", "Let's get your memory back."), id: "recover-memory" },
    ],
    topicExit: { label: "Bring the holodisk aboard", target: "recover-memory" },
    topics: [
      {
        id: "salvage-contents",
        lines: [line("astra", "The last piece of my memory.")],
        question: "What can we collect?",
        returnTo: "topics",
      },
      {
        id: "disabled-weapons",
        lines: [line("astra", "Yes. Its weapons are down.")],
        question: "Is it disabled?",
        returnTo: "topics",
      },
    ],
  },
  flagshipStandDown: { lines: [line("ada", "Archie, stop. It's over.")] },
  flagshipSurrender: {
    lines: [
      line("archie", "It can't be over. Without Astra, I'm lost."),
      line("astra", "You never once asked me to help. You only gave orders."),
      {
        speaker: "archie",
        ...authoredDialogue("...Take the ", { icon: "holodisk", text: "disk" }, "."),
      },
    ],
  },
  phantomSettlement1: {
    lines: [
      line("blurbs", "Blub! The drones are gone!"),
      { ...line("ada", "Can you all come out now?"), id: "leave-homes" },
      line("blurbs", "We haven't left since the Admiral came."),
      line("ada", "You can get through now."),
    ],
    topicExit: { label: "Ask if they can leave", target: "leave-homes" },
    topics: [
      {
        id: "blurb-neighbors",
        lines: [line("blurbs", "We do! We're Blurbs. We wobble, but we stick together.")],
        question: "Who lives here?",
        returnTo: "topics",
      },
      {
        id: "blockade-source",
        lines: [line("blurbs", "The Admiral's drones. They're gone now.")],
        question: "What kept you inside?",
        returnTo: "topics",
      },
    ],
  },
  phantomSettlement2: {
    lines: [
      line("blurbs", "You broke the blockade!"),
      { ...line("ada", "Were people stuck out there?"), id: "ask-travelers" },
      line("blurbs", "Yes! Now they can finally come home."),
      line("ada", "I hope they're back soon."),
    ],
    topicExit: { label: "Ask about stranded travelers", target: "ask-travelers" },
    topics: [
      {
        id: "travel-home",
        lines: [line("blurbs", "Yes! You cleared the way.")],
        question: "Can they come back?",
        returnTo: "topics",
      },
      {
        id: "route-blockade",
        lines: [line("blurbs", "The Admiral's drones.")],
        question: "Who blocked the way?",
        returnTo: "topics",
      },
    ],
  },
  phantomSettlement3: {
    lines: [
      line("dollop", "Thank you, Navigator."),
      { ...line("ada", "Where's the Admiral's flagship?"), id: "find-flagship" },
      line("dollop", "Past the dark nebula."),
      line("dollop", "We'll send word to everyone you've helped."),
    ],
    topicExit: { label: "Ask about the flagship", target: "find-flagship" },
    topics: [
      {
        id: "flagship-location",
        lines: [line("dollop", "Just past the dark nebula. You'll find his flagship there.")],
        question: "Where should I look?",
        returnTo: "topics",
      },
      {
        id: "settlement-message",
        lines: [line("dollop", "Everyone you've helped.")],
        question: "Who will you tell?",
        returnTo: "topics",
      },
    ],
  },
};
