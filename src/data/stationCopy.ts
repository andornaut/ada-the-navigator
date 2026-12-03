export const STATION_NAME_WORDS = [
  "Amber",
  "Beacon",
  "Comet",
  "Dawn",
  "Ember",
  "Fern",
  "Glimmer",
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

export const STATION_KEEPER_COPY = {
  /** The keeper's line when a docking sells charts (gameplay/quests.md "Chart sales"). */
  charts: {
    one: "You charted {landmark}! Here's {amount} Stardust for that chart.",
    several: "You've been charting! Here's {amount} Stardust for your {count} new charts.",
  },
  flavor: {
    1: "We hum while we work.",
    2: "Mind the dust. It gets into everything.",
    3: "The currents are calmer by the docks.",
    4: "Take your time. There’s no hurry here.",
    5: "We leave a light on for travelers.",
    6: "It’s quiet here. You can catch your breath.",
  },
  intro: "Come on in.",
  /**
   * The keeper's line on the galaxy's first docking after its projects unlock, before any chart
   * line (gameplay/player-copy.md "Projects introduction").
   */
  projects: "We're building again! Our community projects are posted beside the job board.",
  returning: ["Good to see you again.", "Back to trade?", "How was the flight in?"],
  /** The first welcome's specialty line, from what the shop sells beside Ammo. */
  shop: {
    equipment: "Need anything for your ship?",
    weapons: "Need a new weapon?",
  },
} as const;
