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

/** A keeper's lines in one stage of the galaxy's main quest. */
export interface StationWelcomeStage {
  readonly first: readonly [string, string];
  readonly later: readonly [string, string, string];
}
/** Where a galaxy's main quest stands for its keepers; Phantom's counts its broken blockades. */
export type StationStage = "arrival" | "partway" | "boss" | "done" | "none" | "some" | "all";

/** The ordinary welcome by quest stage (gameplay/player-copy.md "Ordinary station welcome"). */
export const STATION_WELCOMES: Readonly<
  Record<GalaxyNumber, Readonly<Partial<Record<StationStage, StationWelcomeStage>>>>
> = {
  1: {
    arrival: {
      first: ["Come on in! We hum while we work.", "The growers could use a hand."],
      later: [
        "Hear that hum? That's us at work.",
        "We see a lot of tool kits coming through here.",
        "I wonder how the growers' next harvest will go.",
      ],
    },
    boss: {
      first: ["Rivet needs those spare parts.", "Mind Hammer on the way to the workshop."],
      later: [
        "Hammer's in the way. Take care out there.",
        "Rivet can wait. Get there in one piece.",
        "Those little parts have a big ship in their way.",
      ],
    },
    done: {
      first: ["Good to see you, Ada.", "The outposts trade every day now."],
      later: [
        "We saved you a berth. You're always welcome in Sunflower.",
        "Food one way, spare parts the other!",
        "Rivet and the growers can sort the next load out.",
      ],
    },
    partway: {
      first: ["Heard you met the growers!", "The workshop's good with tools and growing gear."],
      later: [
        "A crate of greens is a fine way to say hello.",
        "A meal from the growers? I'd stop work for that.",
        "The salvagers are good at finding bits that still fit.",
      ],
    },
  },
  2: {
    arrival: {
      first: [
        "Mind the dust. It gets into everything.",
        "Come on in. Miners dock here, dust and all.",
      ],
      later: [
        "Find any good rocks out there?",
        "Miners can tell where a ship's been by the dust on it.",
        "Wipe your boots. Well, your thrusters.",
      ],
    },
    boss: {
      first: [
        "A carrier's holding one of the ore fields.",
        "That's where Claim's drones are waiting.",
      ],
      later: [
        "One ore field is blocked. It isn't the only field.",
        "That carrier doesn't own those rocks.",
        "Mind the carrier if you're headed for its field.",
      ],
    },
    done: {
      first: ["Ada! Mica came in with the others.", "Good to see those ships dock together."],
      later: [
        "Glad you're back. There's a berth waiting for you, too.",
        "Mica had room to bring the ore right in.",
        "Still got plenty of dust. Still got room, too.",
      ],
    },
    partway: {
      first: [
        "We heard what happened at the hub.",
        "There's space at the dock. That's not the trouble.",
      ],
      later: [
        "Getting ore to the dock is work enough.",
        "Nobody should have to wait for an empty sky to dock.",
        "It's good to have someone beside you on the way in.",
      ],
    },
  },
  3: {
    arrival: {
      first: [
        "Welcome, welcome. Get clear of the current and rest.",
        "You get used to hearing the whales out here.",
      ],
      later: [
        "The currents are calmer by the docks.",
        "I like watching the debris go by from inside.",
        "Eight arms, and every one of them waving at you.",
      ],
    },
    boss: {
      first: [
        "Word travels on the currents. The family is together again.",
        "Mind the big drone ship out where their song leads.",
      ],
      later: [
        "The family's song can show you the way.",
        "Listen for the song, but watch for that guard.",
        "That big ship heard the whales, too. Be careful.",
      ],
    },
    done: {
      first: [
        "Ada! Good to see you on this side of the current.",
        "The family is swimming together again.",
      ],
      later: [
        "The calves have been following the grown-ups everywhere.",
        "It's good to hear the whales traveling together.",
        "You can always rest here before the next current.",
      ],
    },
    partway: {
      first: ["You got a whale out of the rocks!", "Good thing you stopped when you did."],
      later: [
        "A whale's call goes a long way on a current.",
        "We Voron ride the currents with the whales.",
        "Hard to spot a whale in all those rocks, isn't it?",
      ],
    },
  },
  4: {
    arrival: {
      first: ["Take your time. There's no hurry here.", "We Avi like to look before we fly."],
      later: [
        "Slowly in, slowly out.",
        "The first slow turn is the hardest one.",
        "Rest your wings. Well, your engines.",
      ],
    },
    boss: {
      first: ["You cleared the Eye, every gate!", "Crossbow's past the exit. Watch your approach."],
      later: [
        "You can catch your breath before you face Crossbow.",
        "You flew the Eye. Don't let Crossbow rush your next turn.",
        "The ship is outside the channel. Give it room.",
      ],
    },
    done: {
      first: [
        "Welcome back, Ada. We tell new pilots about your run.",
        "Come tie up. Even a good pilot needs a rest.",
      ],
      later: [
        "We tell new pilots how you flew through the Eye.",
        "You've earned a quiet dock, young pilot.",
        "The Eye is still a fine place to take your time.",
      ],
    },
    partway: {
      first: ["Elder Loom showed you the rings?", "Take the next one. The rest can wait."],
      later: [
        "A missed ring will still be there when you turn back.",
        "Give yourself room to slow down.",
        "One slow turn, then the next.",
      ],
    },
  },
  5: {
    arrival: {
      first: [
        "We leave a light on for travelers.",
        "One guide beacon's gone dark. Watch your route.",
      ],
      later: [
        "Come in, out of the dark.",
        "It's easy to miss a turn when a guide light goes out.",
        "There's usually a courier passing through.",
      ],
    },
    boss: {
      first: ["One pilot's got a route home. Good.", "Broad Wing is still holding the other ship."],
      later: [
        "That second ship needs a way home, too.",
        "Watch for Broad Wing when you answer the call.",
        "We hope both pilots get to see the beacon lit again.",
      ],
    },
    done: {
      first: ["The guide beacon's lit again.", "Ships can find their way between the settlements."],
      later: [
        "Pip still tells new couriers about the day you went along.",
        "The couriers can use that lane again.",
        "Good to see you, Ada. Our lamp's still on.",
      ],
    },
    partway: {
      first: ["We heard what happened to the beacon.", "Now we know what needs fixing."],
      later: [
        "A dented light can put a whole lane out.",
        "Pip offered to help fix the light.",
        "Between settlements, those little lights matter.",
      ],
    },
  },
  6: {
    all: {
      first: [
        "All three blockades are gone! I was wrong to doubt you.",
        "But Archie's still out there. Be careful.",
      ],
      later: [
        "Everyone's hoping you can stop him.",
        "He's never lost before. But he's never met you.",
        "Come back safe, all right?",
      ],
    },
    none: {
      first: [
        "Oh! You're not one of the Admiral's drones. Come in, quick.",
        "You came to help? Others have tried. But I'm glad you're here.",
      ],
      later: [
        "You came back. I wasn't sure you would.",
        "Keep your voice down. Archie's drones pass by here.",
        "We don't get many visitors since the Admiral came.",
      ],
    },
    some: {
      first: [
        "Is it true? You broke a blockade?",
        "I didn't think anyone could. Please be careful.",
      ],
      later: [
        "The Admiral won't like this. But we do.",
        "People are starting to talk about going home.",
        "Maybe you really can do it.",
      ],
    },
  },
};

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
  /** The specialty line of a station's first welcome in a stage. */
  shop: "Need anything for your ship?",
} as const;
