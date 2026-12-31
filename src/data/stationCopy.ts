import type { GalaxyNumber } from "./types.ts";

export const MINING_HUB_NAME = "The Mining Hub";

export const STATION_NAME_WORDS = [
  "Amber",
  "Beacon",
  "Comet",
  "Dawn",
  "Ember",
  "Fern",
  "Haven",
  "Iris",
  "Juniper",
  "Kite",
  "Lantern",
  "Meadow",
  "Nova",
  "Orbit",
  "Pebble",
] as const;

export const STATION_ALTERNATE_COLUMN_WORDS = [
  "Birch",
  "Cloud",
  "Drift",
  "Dune",
  "Flare",
  "Frost",
  "Lake",
  "Lark",
  "Maple",
  "Pearl",
  "Pine",
  "Reed",
  "Ridge",
  "Shore",
  "Vale",
] as const;

export const STATION_EQUAL_INDEX_WORDS = [
  "Aster",
  "Breeze",
  "Cedar",
  "Clover",
  "Coral",
  "Dusk",
  "Rook",
  "Flint",
  "Grove",
  "Harbor",
  "Loam",
  "Mist",
  "Moss",
  "Opal",
  "Spruce",
] as const;

export const KEEPER_NAME_PARTS = {
  1: [
    ["Pollen", "Petal", "Amber"],
    ["Goldwing", "Bloom", "Honeycomb"],
  ],
  2: [
    ["Flint", "Shale", "Chert"],
    ["Pebble", "Copper", "Ridge"],
  ],
  3: [
    ["Cove", "Eddy", "Foam"],
    ["Tide", "Current", "Shell"],
  ],
  4: [
    ["Fern", "Rush", "Aster"],
    ["Reedwing", "Thread", "Stillwater"],
  ],
  5: [
    ["Prism", "Tick", "Arc"],
    ["Beacon", "Lamplight", "Compass"],
  ],
  6: [
    ["Dew", "Puddle", "Wisp"],
    ["Ripple", "Drift", "Glow"],
  ],
} as const;

export interface StationWelcomeStage {
  readonly first: readonly [string, string];
  readonly later: readonly [string, string, string];
  readonly minimumBroken: number;
}

export const STATION_WELCOMES = {
  1: {
    flavor: [
      "We hum while we work.",
      "I'm keeping an eye on the growers' next harvest.",
      "We see a lot of tool kits coming through here.",
    ],
  },
  2: {
    flavor: [
      "Mind the dust. It gets into everything.",
      "Miners can tell where a ship’s been by the dust on it.",
      "We hear about new ore seams before the charts do.",
    ],
  },
  3: {
    flavor: [
      "The currents are calmer by the docks.",
      "You get used to hearing the whales out here.",
      "I like watching the debris go by from inside.",
    ],
  },
  4: {
    flavor: [
      "Take your time. There’s no hurry here.",
      "The first slow turn is the hardest one.",
      "New pilots practice their braking right out there.",
    ],
  },
  5: {
    flavor: [
      "We leave a light on for travelers.",
      "There’s usually a courier passing through.",
      "The settlers know which beacons to follow home.",
    ],
  },
  6: {
    stages: [
      {
        first: [
          "Oh! You're not one of the Admiral's drones. Come in, quick.",
          "You came to help? Others have tried. But I'm glad you're here.",
        ],
        later: [
          "You came back. I wasn't sure you would.",
          "Keep your voice down. Archie's drones pass by here.",
          "We don't get many visitors since the Admiral came.",
        ],
        minimumBroken: 0,
      },
      {
        first: [
          "Is it true? You broke a blockade?",
          "I didn't think anyone could. Please be careful.",
        ],
        later: [
          "The Admiral won't like this. But we do.",
          "People are starting to talk about going home.",
          "Maybe you really can do it.",
        ],
        minimumBroken: 1,
      },
      {
        first: [
          "All three blockades are gone! I was wrong to doubt you.",
          "But Archie's still out there. Be careful.",
        ],
        later: [
          "Everyone's hoping you can stop him.",
          "He's never lost before. But he's never met you.",
          "Come back safe, all right?",
        ],
        minimumBroken: 3,
      },
    ],
  },
} as const satisfies Readonly<
  Record<
    GalaxyNumber,
    | { readonly flavor: readonly [string, string, string] }
    | { readonly stages: readonly [StationWelcomeStage, ...StationWelcomeStage[]] }
  >
>;

export const STATION_KEEPER_COPY = {
  board: {
    jobs: [
      "If you have time, take a look at the job board.",
      "There's a job on the board for a pilot who knows the area.",
    ],
  },
  /** The keeper's line when a docking sells charts (gameplay/quests.md "Chart sales"). */
  charts: {
    one: "A chart of {landmark}! Here's your {amount} Stardust.",
    several: "You've been busy! Here's {amount} Stardust for your {count} new charts.",
  },
  funded: {
    channelLights: [
      "We watched the late practice run from here last night.",
      "Young pilots are staying for one more run after dark.",
    ],
    courierSchool: [
      "Pip sent out a new courier on their first route today.",
      "The new couriers know where to ask for help before they leave.",
    ],
    currentBuoys: [
      "The new buoys gave us a quiet ride in this morning.",
      "Travelers can follow the current without asking for a guide.",
    ],
    dockingBay: [
      "Two crews unloaded at once this morning.",
      "Mica has company at the dock every day now.",
    ],
    greenhouseRing: [
      "The growers sent over more food than we could eat.",
      "We traded for fresh greens this morning, right off the ring.",
    ],
    hubRepairs: [
      "You can see the hub lights from the ore fields again.",
      "We finished the morning shift without a single power cut.",
    ],
    loomHall: [
      "The new hall is full of first-time pilots.",
      "You can hear the students laughing when they miss a gate.",
    ],
    nurseryBeacon: [
      "The calves have settled down by their light.",
      "The nursery is easy to spot even from the far current now.",
    ],
    practiceBerth: [
      "A pilot took a break at the new berth, then cleared the run.",
      "We stopped at the new berth to watch the lesson this morning.",
    ],
    quietCrossing: [
      "We waited for three calves to cross before leaving today.",
      "The young ones are taking their time at the crossing now.",
    ],
    routeExchange: [
      "A courier's note saved me a trip down the wrong lane.",
      "Check the route rack if you get a chance. It's filling up.",
    ],
    salvageBeacons: [
      "One of the new lights led us straight to a missing crate.",
      "The salvage crews make it home earlier with those lights.",
    ],
    spareBeacon: [
      "The backup light came on during yesterday's repair.",
      "There's a spare light waiting if we ever need it again.",
    ],
    workshopCrane: [
      "That crane lifted a whole hauler yesterday.",
      "The workshop is taking on jobs we used to send away.",
    ],
  } satisfies Readonly<Record<string, readonly [string, string]>>,
  intro: "Come on in.",
  job: {
    bounty: [
      "No one's had to dodge that drone ship since you took the job.",
      "Pilots are using the short way again, thanks to you.",
    ],
    delivery: [
      "We heard your delivery made it through.",
      "The crew at the other end sends their thanks.",
    ],
    rematch: [
      "That captain won't be bothering anyone for a while.",
      "The whole station heard about your fight with that captain.",
    ],
    rescue: [
      "Word got back that you brought a stranded crew to safety.",
      "The rescue crews were glad to hear you got there in time.",
    ],
    search: ["The owner came by to say thanks.", "I hear you tracked down a missing item."],
    survey: [
      "That survey helped us update the local chart.",
      "We've been using your survey to show pilots where to look.",
    ],
  },
  /** Every third docking's invitation, in turn, while the galaxy has an unfunded project. */
  projectInvitations: [
    "We're still saving for the {project}. Want to help?",
    "Check the project board to see what we're building.",
    "Help with the {project}, and you'll make a friend.",
    "If you're staying a while, come see what we're funding.",
  ],
  /**
   * The keeper's line on the galaxy's first docking after its projects unlock, before any chart
   * line (gameplay/player-copy.md "Projects introduction").
   */
  projects:
    "We're building again! Our community projects are posted beside the job board. " +
    "Lend a hand, and you'll make a friend out here.",
  returning: ["Good to see you again.", "Back to trade?", "How was the flight in?"],
  /** The first welcome's specialty line, after the galaxy's flavor. */
  shop: "Need anything for your ship?",
  story: {
    1: [
      "Good to see you, Ada. The outposts trade every day now.",
      "We saved you a berth. You're always welcome in Sunflower.",
    ],
    2: [
      "Ada! Mica came in with the others this morning.",
      "Glad you're back. There’s a berth waiting for you, too.",
    ],
    3: [
      "Word travels on the currents. The family is together again.",
      "Ada! The calves have been following the grown-ups everywhere.",
    ],
    4: [
      "Welcome back. We tell new pilots about your run through the Eye.",
      "Come tie up, Ada. Even a good pilot needs a rest.",
    ],
    5: [
      "We can see the guide lights from here again. Good to see you, Ada.",
      "Pip still tells the new couriers about the day you went with him.",
    ],
    6: [
      "The supply ships are coming through again. Welcome back, Ada.",
      "We leave a dock light on for you now.",
    ],
  },
} as const;
