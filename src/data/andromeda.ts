import { authoredDialogue } from "./authoredDialogue.ts";
import type { InteractionTopicReturn } from "./conversations.ts";
import type { DialogueText } from "./dialogueText.ts";
import { carriedItemName } from "./itemNames.ts";
import type { SpaceChapter } from "./types.ts";

/** Andromeda's approved chapter, keyed by stable galaxy id 5. */
const BEACON_PARTS_STEP = [
  "Bring ",
  { icon: "cargo", text: "beacon parts" },
  " to the dark beacon",
] as const;
const BEACON_PARTS_DELIVERY = authoredDialogue(...BEACON_PARTS_STEP, ".");

export const ANDROMEDA_CHAPTER: SpaceChapter = {
  dialogue: {},
  name: "The Dark Beacon",
  nextSteps: [
    "Explore",
    "Go to the beacon",
    "Find Pip",
    "Follow Pip",
    "Find the ships",
    "Light the lamps",
    "Find Pip",
    "Fix the beacon",
    "Head home",
  ],
  objectives: [
    "Explore the galaxy",
    "Check the dark guide beacon",
    "Talk with Pip",
    "Follow Pip to the settlers’ station",
    "Help the two lost ships get home",
    "Help the two lost ships get home",
    "Meet Pip to collect beacon parts",
    authoredDialogue(...BEACON_PARTS_STEP).text,
    "Go home to Earth when ready",
  ],
  openingClue: "Beacons light the way between settlements. Follow them to one that's gone dark.",
};

export interface AndromedaLine {
  readonly inlineText?: DialogueText;
  readonly id?: string;
  readonly speaker?: string;
  readonly text: string;
}

export interface AndromedaConversation {
  /** The named action that replaces Next at the outcome and continues the conversation. */
  readonly action?: string;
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
        text: "They keep getting lost. It must be Archie's drones. Everyone's scared to fly.",
      },
      {
        speaker: "Wick",
        text: "See that bright spiral? It's easy to get lost there without beacons.",
      },
      { speaker: "Ada", text: "I'll go take a look at that beacon." },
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
    topicExit: { label: "Are the ships all right?", target: "ships" },
  },
  confession: {
    lines: [
      { speaker: "Ada", text: "Pip, did you see the dent in the beacon?" },
      {
        id: "pip-confesses",
        speaker: "Pip",
        text: "You noticed? I did it. I was late, so I flew too fast and I clipped it.",
      },
      { speaker: "Ada", text: "Have you told anyone?" },
      { speaker: "Pip", text: "No. I was too scared." },
      {
        speaker: "Pip",
        ...authoredDialogue(
          "And, um... I found this ",
          { icon: "holodisk", text: "disk" },
          " floating by the beacon. It was so strange and shiny. I kept it.",
        ),
      },
      {
        speaker: "Ada",
        text: "I won't tell on you, Pip. I'll go with you when you tell them.",
      },
    ],
    party: "Pip",
    questions: [
      {
        id: "pip-cargo",
        label: "What do you carry?",
        returnTo: "topics",
        speaker: "Pip",
        text: "Mail between settlements. I'm good at it! Mostly. Sometimes I rush.",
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
        text: "No one shot this beacon. It's dented, like something bumped into it.",
      },
    ],
    party: "Astra",
  },
  firstLostShip: {
    lines: [
      {
        speaker: "Lost pilot",
        text: "The beacon went dark, and I lost my way. Then the drones came.",
      },
      { speaker: "Ada", text: "They're gone now. Are you all right?" },
      {
        speaker: "Lost pilot",
        text: "I am now. But all the lamps went out. I can't see the way home.",
      },
      {
        speaker: "Astra",
        text: "They aren't broken, just dark. Get close to one, Ada, and you can light it.",
      },
      { speaker: "Ada", text: "Then we'll light the whole way. Follow the lamps!" },
    ],
    party: "Lost pilot",
  },
  holodisk: {
    lines: [
      { speaker: "Pip", text: "This belongs to your ship, doesn't it?" },
      { id: "astra-memory", speaker: "Ada", text: "Yes. It's part of Astra's memory." },
      { speaker: "Pip", text: "I should've given it back right away. Here." },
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
        text: "It was so strange and shiny. I know I should've given it back.",
      },
    ],
    topicExit: { label: "Tell Pip about the disk", target: "astra-memory" },
  },
  ownsUp: {
    lines: [
      { speaker: "Pip", text: "I clipped the beacon. I was flying too fast." },
      {
        id: "wick-responds",
        speaker: "Wick",
        text: "Oh! So it wasn't the drones. Thanks for telling us, Pip.",
      },
      { speaker: "Wick", text: "Two ships are still lost out there. Can you find them?" },
      { speaker: "Ada", text: "We'll find them." },
      {
        speaker: "Pip",
        text: "It's my fault. Find them first, please. Then I'll help fix the beacon.",
      },
    ],
    party: "Wick",
    questions: [
      {
        id: "beacon-damage",
        label: "What needs fixing?",
        returnTo: "topics",
        speaker: "Wick",
        text: "The light Pip clipped. Without it, ships miss the turn.",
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
    // Continues into Pip's holodisk handover in the same conversation.
    action: "Pip, what are you holding?",
    lines: [
      {
        speaker: "Ada",
        ...authoredDialogue("We brought the ", { icon: "cargo", text: "beacon parts" }, "."),
      },
      { id: "fix-beacon", speaker: "Pip", text: "Let's get that beacon working!" },
      { speaker: "Wick", text: "It's back on! Now the ships can find their way." },
      { speaker: "Ada", text: "I see it!" },
    ],
    party: "Wick",
    questions: [
      {
        id: "beacon-users",
        label: "Who needs the beacon?",
        returnTo: "topics",
        speaker: "Wick",
        text: "Every ship that flies between the settlements.",
      },
      {
        id: "repaired-damage",
        label: "What was damaged?",
        returnTo: "topics",
        speaker: "Wick",
        text: "The light. Pip clipped it, and the beacon went dark.",
      },
    ],
    topicExit: { label: "Give Pip the parts", target: "fix-beacon" },
  },
  secondLostShip: {
    lines: [
      {
        speaker: "Lost pilot",
        text: "I've been flying in circles. Without the beacon, every star looks the same.",
      },
      { speaker: "Ada", text: "We're going to fix it." },
      { speaker: "Lost pilot", text: "Did the drones break it?" },
      {
        speaker: "Ada",
        text: "No, it was an accident. The pilot told everyone what happened.",
      },
      { speaker: "Ada", text: "We'll light the lamps. Just follow them home." },
    ],
    party: "Lost pilot",
  },
} as const satisfies Readonly<Record<string, AndromedaConversation>>;

/** Pip can explain the damage before Ada inspects it. */
const ANDROMEDA_CONFESSION_WITHOUT_INSPECTION: readonly AndromedaLine[] = [
  { speaker: "Ada", text: "Pip, do you know what happened to the beacon?" },
  {
    id: "pip-confesses",
    speaker: "Pip",
    text: "Um... yeah. I did it. I was late, so I flew too fast and I clipped it.",
  },
];

export type AndromedaConversationId = keyof typeof ANDROMEDA_CONVERSATIONS;

/** The Wick exchanges that belong to a real station visit, which Station Talk shows. */
export const ANDROMEDA_STATION_TOPICS = [
  "arrival",
  "ownsUp",
] as const satisfies readonly AndromedaConversationId[];

/** The Use button's name at the dark beacon while Ada carries its parts. */
export const ANDROMEDA_REPAIR_LABEL = "Fix beacon";

/** Stable story-role ids; stations retain their real seeded station ids. */
export const ANDROMEDA_LANE_COURIER = {
  id: "andromeda:lane-courier",
  line: { speaker: "pip", text: "Look. They're using the lane again." },
  sighting: "andromeda:lane-courier:sighted",
} as const;

/** The lost ships in the order Ada finds them; each id also names its conversation. */
export const ANDROMEDA_LOST_SHIPS = ["firstLostShip", "secondLostShip"] as const;
/** The sprite of a lost ship that follows its lamps. */
export const FOLLOWING_LOST_SHIP = "andromeda:following-lost-ship";
export type AndromedaLostShip = (typeof ANDROMEDA_LOST_SHIPS)[number];

/** The radio lines around the search: once Pip owns up, and as each ship's last lamp lights. */
export const ANDROMEDA_SEARCH_LINES = {
  firstLostShip: [
    { speaker: "lostPilot", text: "I can see home! Thank you!" },
    {
      sendsTo: "secondLostShip",
      speaker: "astra",
      text: "I hear the other ship! I've marked it on the map. Something big is out there with it.",
    },
  ],
  ownsUp: [
    {
      sendsTo: "firstLostShip",
      speaker: "astra",
      text: "I can hear a ship calling for help. I've marked it on the map.",
    },
  ],
  secondLostShip: [
    { speaker: "lostPilot", text: "I know where I am now! Thank you!" },
    {
      speaker: "pip",
      text: "You got them both home! Meet me at the settlement. The spare beacon parts are there.",
    },
  ],
} as const;

/** Astra's line at the first lamp Ada lights. Its id outlives a galaxy restart: once per save. */
export const LAMP_LIT_CUE = {
  id: "lamp-lit",
  line: {
    speaker: "astra",
    text: "It's lit! Drones stay out of the light. You're safe in it if you don't shoot.",
  },
} as const;

/** Astra's line as the next dark lamp comes on screen, by the lamp's place in its lane. */
export const LAMP_PROMPTS = {
  drones: { speaker: "astra", text: "Drones by the lamp! Light it, and they'll have to back off." },
  first: {
    speaker: "astra",
    text: "There's a lamp! Fly closer, then press {useIcon} to light it.",
  },
  last: { speaker: "astra", text: "That's the last lamp. Light it, and they're home!" },
  others: [
    { speaker: "astra", text: "Here's the next one. Light it up!" },
    { speaker: "astra", text: "Another dark one. Light it, Ada!" },
  ],
} as const;

/** From the settlement with the parts to where Pip waits, in world units. */
export const PIP_PARTS_DISTANCE = 80;

/** The lane of Pip's late letter, whose lamps lead to Glim and to no lost ship. */
export const GLIM_LANE = "glim";

/** The lamp lanes (gameplay/rules.md "Lamp lanes"), in world units and seconds. */
export const ANDROMEDA_LAMPS = {
  /** The farthest a lamp stands from the straight line, to each side in turn. */
  bend: 300,
  /** From the Last Lamp to the last lamp of its lane. */
  besideGlim: 200,
  /** From the home's exclusion zone to the last lamp, past the lamp's own clearance. */
  besideHome: 0,
  /** Open ground round a lamp. */
  clearance: 60,
  /** Lamps in a lane. */
  count: [3, 6],
  /** From the ship to its first lamp. */
  first: 250,
  /** The first lane keeps this far from the second ship and Broad Wing beside it. */
  guard: 1500,
  /** Ada holds her fire this long before the light protects her again. */
  holdFireSeconds: 3,
  /** Radius of a lit lamp's light. */
  light: 320,
  /** The role of a light among the zones enemies keep out of. */
  lightRole: "lampLight",
  /** Between a lamp and any other lamp or story place. */
  placeGap: 400,
  /** A blocked lamp moves by up to this many steps. */
  searchRings: 20,
  searchStep: 60,
  /** The lost ship waits this far short of a lamp. */
  shipGap: 70,
  spacing: 1000,
  /** The spread of the drones round the middle lamp. */
  swarmSpread: 110,
  /** Screen px from the view's top and bottom edges to the first lamp, with Ada at the ship. */
  viewMargin: 70,
} as const;

/** Pip's answer to Use while Ada looks for the lost ships. */
export const ANDROMEDA_PIP_SEARCH_LINE = {
  speaker: "pip",
  text: "They're lost because of me. Please find them.",
} as const;

/** Pip's answer to an explicit Use at him with no conversation due, on each follow leg's stage. */
export const ANDROMEDA_PIP_USE_LINES = {
  3: { speaker: "pip", text: "This way! I'll fly slow this time, promise." },
  4: { speaker: "pip", text: "The parts are at the settlement. Stay close!" },
  5: {
    sendsTo: "darkBeacon",
    speaker: "pip",
    text: "The beacon's this way. Let's fix it.",
  },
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
  const entry = ANDROMEDA_CONVERSATIONS[id];
  return id === "confession" && progress.stage === 1
    ? { ...entry, lines: [...ANDROMEDA_CONFESSION_WITHOUT_INSPECTION, ...entry.lines.slice(2)] }
    : entry;
}
