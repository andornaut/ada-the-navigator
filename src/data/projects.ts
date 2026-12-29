import type { Conversation, Speaker } from "./conversations.ts";
import type { LabelKey } from "./labels.ts";
import type { GalaxyNumber } from "./types.ts";

/** How a project's ally joins the Phantom finale: an enemy behaviour rule, or the whales' current. */
export type ProjectAlly = "chase" | "current" | "escort";

type LabelSuffix<Prefix extends string> = LabelKey extends infer Key
  ? Key extends `${Prefix}${infer Suffix}`
    ? Suffix
    : never
  : never;
/** A project's label suffix: one with both an effect line and a description declared. */
export type ProjectCopy = LabelSuffix<"projectAbout"> & LabelSuffix<"projectEffect">;

/** A community project Ada can fund with Stardust once its galaxy's chapter is complete. */
export interface CommunityProject {
  readonly ally: ProjectAlly;
  /** The suffix of its effect line's and description's label keys (projectEffect, projectAbout). */
  readonly copy: ProjectCopy;
  /** Stardust to fund it in full, paid in parts. */
  readonly cost: number;
  /** Its shop glyph in the UI manifest (art/projects.md). */
  readonly icon: string;
  readonly id: string;
  readonly name: string;
  /** Its cost in earlier saves: one that paid exactly this keeps it funded at any later cost. */
  readonly previousCost: number;
  /** Where its world change shows: the site's destination or landmark. */
  readonly site: string;
  readonly speaker: Speaker;
  /** The speaker's thank-you line once it is funded. */
  readonly thanks: string;
}

/**
 * Cartwheel amounts, older than its projects' previousCost, that fully funded them; a save lists
 * the projects paid at these.
 */
export const CARTWHEEL_PREVIOUS_PROJECT_COSTS: Readonly<Record<string, number | undefined>> = {
  dockingBay: 600,
  hubRepairs: 450,
};

// Each galaxy's community projects (gameplay/economy.md "Donations"), with provisional costs.
// Funding one plays its thank-you line, changes the world at its site, counts toward achievements
// and makes one ally for the finale; none gives combat power outside it.
export const PROJECTS: Readonly<Partial<Record<GalaxyNumber, readonly CommunityProject[]>>> = {
  1: [
    {
      ally: "escort",
      copy: "Greenhouse",
      cost: 300,
      icon: "icon-project-greenhouse-ring",
      id: "greenhouseRing",
      name: "Greenhouse ring",
      previousCost: 300,
      site: "growers",
      speaker: "grower",
      thanks: "A whole ring of greenhouses! Now we can grow enough to share.",
    },
    {
      ally: "chase",
      copy: "Crane",
      cost: 265,
      icon: "icon-project-workshop-crane",
      id: "workshopCrane",
      name: "Workshop crane",
      previousCost: 265,
      site: "workshop",
      speaker: "workshop",
      thanks: "With this crane we can lift whole ships. Thank you for building with us.",
    },
    {
      ally: "escort",
      copy: "Beacons",
      cost: 225,
      icon: "icon-project-salvage-beacons",
      id: "salvageBeacons",
      name: "Salvage beacons",
      previousCost: 225,
      site: "salvagers",
      speaker: "salvager",
      thanks: "These beacons will help us find lost things. Nothing out here stays lost for long.",
    },
  ],
  2: [
    {
      ally: "chase",
      copy: "DockingBay",
      cost: 1095,
      icon: "icon-project-docking-bay",
      id: "dockingBay",
      name: "Second docking bay",
      previousCost: 850,
      site: "hub",
      speaker: "miner",
      thanks: "A second bay. Nobody has to wait alone anymore.",
    },
    {
      ally: "escort",
      copy: "HubRepairs",
      cost: 835,
      icon: "icon-project-hub-repairs",
      id: "hubRepairs",
      name: "Hub repairs",
      previousCost: 650,
      site: "hub",
      speaker: "station",
      thanks: "The hub is good as new. There is room for everyone, and now it shows.",
    },
  ],
  3: [
    {
      ally: "current",
      copy: "Nursery",
      cost: 395,
      icon: "icon-project-nursery-beacon",
      id: "nurseryBeacon",
      name: "Nursery beacon",
      previousCost: 450,
      site: "family",
      speaker: "whaleFamily",
      thanks: "The young ones can rest by its light. Thank you for looking after them.",
    },
    {
      ally: "escort",
      copy: "CurrentBuoys",
      cost: 330,
      icon: "icon-project-current-buoys",
      id: "currentBuoys",
      name: "Current-map buoys",
      previousCost: 375,
      site: "whalesCurrent",
      speaker: "whaleFamily",
      thanks: "The buoys hum the currents back to us. No one will drift off course now.",
    },
    {
      ally: "escort",
      copy: "QuietCrossing",
      cost: 265,
      icon: "icon-project-quiet-crossing",
      id: "quietCrossing",
      name: "Quiet crossing",
      previousCost: 300,
      site: "family",
      speaker: "whaleFamily",
      thanks: "The ships wait here now. The little ones can cross without hurrying.",
    },
  ],
  4: [
    {
      ally: "escort",
      copy: "ChannelLights",
      cost: 520,
      icon: "icon-project-channel-lights",
      id: "channelLights",
      name: "Channel lights",
      previousCost: 525,
      site: "needlePractice",
      speaker: "elderLoom",
      thanks: "Young pilots can practice even in the dark now. Patience needs light.",
    },
    {
      ally: "chase",
      copy: "LoomHall",
      cost: 370,
      icon: "icon-project-loom-hall",
      id: "loomHall",
      name: "Loom hall",
      previousCost: 375,
      site: "station",
      speaker: "avi",
      thanks: "A hall for teaching. Every pilot here started with a wobbly first gate.",
    },
    {
      ally: "escort",
      copy: "PracticeBerth",
      cost: 345,
      icon: "icon-project-practice-berth",
      id: "practiceBerth",
      name: "Practice berth",
      previousCost: 350,
      site: "needlePractice",
      speaker: "elderLoom",
      thanks: "A young pilot sat here all morning. By afternoon, they were ready to try again.",
    },
  ],
  5: [
    {
      ally: "escort",
      copy: "CourierSchool",
      cost: 590,
      icon: "icon-project-courier-school",
      id: "courierSchool",
      name: "Courier school",
      previousCost: 525,
      site: "station",
      speaker: "pip",
      thanks: "Now every new courier learns to slow down and speak up. Thanks, Ada.",
    },
    {
      ally: "escort",
      copy: "SpareBeacon",
      cost: 505,
      icon: "icon-project-spare-beacon",
      id: "spareBeacon",
      name: "Spare beacon",
      previousCost: 450,
      site: "darkBeacon",
      speaker: "settler",
      thanks: "If a beacon ever goes dark again, this one will light the way.",
    },
    {
      ally: "escort",
      copy: "RouteExchange",
      cost: 450,
      icon: "icon-project-route-exchange",
      id: "routeExchange",
      name: "Route exchange",
      previousCost: 400,
      site: "pip",
      speaker: "pip",
      thanks:
        "Someone left a note about a turn they missed. It saved the next pilot the same trip.",
    },
  ],
};

/** A galaxy's community projects. */
export function galaxyProjects(galaxy: GalaxyNumber): readonly CommunityProject[] {
  return PROJECTS[galaxy] ?? [];
}

/**
 * Who sends each galaxy's projects message and its two lines (gameplay/player-copy.md "Projects
 * introduction"); Astra relays the whole message on the galaxy's first flight after its projects
 * unlock.
 */
export const PROJECT_INTRODUCTIONS: Readonly<
  Partial<
    Record<GalaxyNumber, { readonly name: string; readonly lines: readonly [string, string] }>
  >
> = {
  1: {
    lines: [
      "Our exchange is running, thanks to you!",
      "Every station here is saving Stardust to build something new. Want to help?",
    ],
    name: "the growers",
  },
  2: {
    lines: [
      "The hub is open to everyone now.",
      "Every station is taking Stardust to make room for all of us.",
    ],
    name: "Quartz",
  },
  3: {
    lines: [
      "I'm home with my family again.",
      "The stations here are gathering Stardust for things that keep our young ones safe.",
    ],
    name: "Marlo",
  },
  4: {
    lines: [
      "You threaded the Eye with patience. Now help our young pilots.",
      "The stations are gathering Stardust for the practice channel.",
    ],
    name: "Elder Loom",
  },
  5: {
    lines: [
      "The beacon's lit and the routes are safe again.",
      "The stations are collecting Stardust to keep them that way. Want to pitch in?",
    ],
    name: "Pip",
  },
};

/** The seen key of a galaxy's projects line at its first docking after they unlock. */
export function projectsWelcomeKey(galaxy: GalaxyNumber): string {
  return `projects:welcome:${galaxy}`;
}

/** Each galaxy's relayed projects message, which plays once a save. */
export const PROJECT_RELAYS: readonly Conversation[] = Object.entries(PROJECT_INTRODUCTIONS).map(
  ([key, { lines, name }]) => {
    const galaxy = Number(key) as GalaxyNumber;
    return {
      id: `projects:relay:${galaxy}`,
      lines: [
        { speaker: "astra", text: `Message from ${name}.` },
        ...lines.map((text) => ({ speaker: "astra" as const, text })),
        { mood: "happy", speaker: "ada", text: "Count me in!" },
      ],
      priority: "lore",
      repeat: "never",
      trigger: { galaxy, kind: "projects" },
    };
  },
);

/** Each project's thank-you, a one-line space conversation that plays once, when it is funded. */
export const PROJECT_THANKS: readonly Conversation[] = Object.values(PROJECTS)
  .flat()
  .map(({ id, speaker, thanks }) => ({
    id: `funded:${id}`,
    lines: [{ speaker, text: thanks }],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "funded", project: id },
  }));
