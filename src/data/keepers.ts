import type { CastKey } from "./cast.ts";
import type { GalaxyNumber } from "./types.ts";

// Station keepers (gameplay/rules.md "Species and greeters", gameplay/player-copy.md
// "Greeters"): each galaxy's three keepers, in the order stations take them by rank, and the
// greeting lines its keepers share. Phantom uses a separate post-chapter greeting.

export interface KeeperGreetings {
  /** The full greeting on a station's first docking, shown a line at a time. */
  readonly first: readonly [string, string, string];
  /** One line on each later docking, in turn. */
  readonly later: readonly [string, string, string, ...string[]];
}

export interface GalaxyKeepers {
  /** The lines the galaxy's station keepers share. */
  readonly greetings: KeeperGreetings;
  /** Cartwheel's mining hub's own lines, which Quartz alone greets with. */
  readonly hub?: KeeperGreetings;
  /** Its keepers by rank, as cast keys. Cartwheel's first, Quartz, keeps the mining hub alone. */
  readonly keepers: readonly [CastKey, CastKey, CastKey];
}

export const KEEPERS: Readonly<Partial<Record<GalaxyNumber, GalaxyKeepers>>> = {
  1: {
    greetings: {
      first: [
        "Bzz, hello! A new face at our station. I'm the keeper here.",
        "We Bumbles hum while we work. It makes heavy jobs feel lighter.",
        "Trade your Stardust, or take a job. Every bit of help counts.",
      ],
      later: [
        "Welcome back! The whole station is humming today.",
        "Back again? Good. Many wings make light work.",
        "Hello, friend. The shop is open, and the job board is full.",
      ],
    },
    keepers: ["saffron", "bramble", "nectar"],
  },
  2: {
    // Every Cartwheel station but the hub, Slate's or Garnet's.
    greetings: {
      first: [
        "Welcome! Mind the dust. I'm the keeper here.",
        "We Cobbles are made of stone, so a little bump never bothers us.",
        "Trade your Stardust, or take a job. There's room for everyone.",
      ],
      later: [
        "Welcome back! Wipe your boots. Well, your thrusters.",
        "Hello again! Find any good rocks out there?",
        "Back again. There's always room here.",
      ],
    },
    hub: {
      first: [
        "Welcome to the hub! Mind the dust. I'm the keeper here.",
        "We Cobbles are made of stone, so a little bump never bothers us.",
        "Trade your Stardust, or take a job. There's room for everyone.",
      ],
      later: [
        "Welcome back! Wipe your boots. Well, your thrusters.",
        "Hello again! Find any good rocks out there?",
        "Back again. There's always room at the hub.",
      ],
    },
    keepers: ["quartz", "slate", "garnet"],
  },
  3: {
    greetings: {
      first: [
        "Oh, a visitor! Welcome, welcome. I'm the keeper of this station.",
        "We Voron ride the currents with the whales. They're our oldest friends.",
        "Trade, rest or take a job. Mind the currents on your way out.",
      ],
      later: [
        "Welcome back! The currents brought you right to us.",
        "Hello again. Eight arms, and every one of them waving at you.",
        "Back so soon? The whales were singing about you.",
      ],
    },
    keepers: ["ripple", "coral", "brine"],
  },
  4: {
    greetings: {
      first: [
        "Welcome, young pilot. Rest your wings. Well, your engines.",
        "We Avi stand still a long time before we move. It helps us see clearly.",
        "Trade or take a job. There's no hurry here.",
      ],
      later: [
        "Welcome back. Slowly in, slowly out.",
        "Ah, the young pilot. You docked beautifully.",
        "Hello again. Stay as long as you need.",
      ],
    },
    keepers: ["sedge", "willow", "marsh"],
  },
  5: {
    greetings: {
      first: [
        "Hello, traveler! Come into the light. I'm the keeper of this station.",
        "We Munix were built to follow the beacons. They light our way home.",
        "Trade your Stardust, or take a job. We trade fairly here.",
      ],
      later: [
        "Welcome back! Our lamps are always lit for you.",
        "Hello again, traveler. Safe flying out there?",
        "Back again! Come in, out of the dark.",
      ],
    },
    keepers: ["lumen", "dial", "cog"],
  },
};

/** Admiral Archie's greeting after Phantom's completed aftermath, at its real stations only. */
export const PHANTOM_KEEPER_GREETINGS: KeeperGreetings = {
  first: [
    "Ah. The navigator. Welcome to the Blurbs' station.",
    "I'm helping fix their docks. Slower than conquering. I prefer it.",
    "Trade, or take a job. The Blurbs insist I say please.",
  ],
  later: [
    "Welcome back, Navigator.",
    "I'm learning to take my time with these docks.",
    "Astra still flies with you, I see. Good.",
    "I built those drones to obey. Now they obey no one. I'm sorry, Navigator.",
  ],
};

/** An Andromeda settler's two lines, the first time Ada comes within Talk range of a settlement. */
export const SETTLER_GREETING: readonly [string, string] = [
  "Hello! You found our little settlement.",
  "Couriers bring the mail. The beacons bring us visitors. Welcome!",
];

/** The seen-conversations id under which one settlement's greeting is saved. */
export function settlerGreetingId(settlement: string): string {
  return `greeting:5:${settlement}`;
}
