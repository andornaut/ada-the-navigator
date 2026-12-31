import type { Speaker } from "./conversations.ts";

// The cast's portraits (art/conversation.md "Cast portraits", the station keepers in art/station.md
// "Keepers") and name tabs (art/controls.md "Conversation box"). Each key has a 32 sheet
// `{key}-portrait` and a 22 compact sheet `{key}-portrait-compact` in its galaxy's manifest, or
// the core one, with the one frame `neutral`. Named characters show their names on name tabs in
// place of the copy's role labels (gameplay/rules.md "Species and greeters").

export type CastKey =
  | "blocking-pilot"
  | "blurb-settler"
  | "dollop"
  | "glim"
  | "loom"
  | "pip"
  | "reed"
  | "settler"
  | "settler-greeter"
  | "bramble"
  | "brine"
  | "clover"
  | "cog"
  | "coral"
  | "dial"
  | "family"
  | "garnet"
  | "grandma"
  | "jasper"
  | "lumen"
  | "marlo"
  | "marsh"
  | "mica"
  | "nectar"
  | "opal"
  | "patch"
  | "quartz"
  | "ripple"
  | "rivet"
  | "saffron"
  | "sedge"
  | "slate"
  | "willow";

/** Where a key's sheets live: the core portraits or a galaxy's own. */
export type CastHome =
  "andromeda" | "cartwheel" | "core" | "needle" | "phantom" | "sunflower" | "whirlpool";

export interface CastMember {
  readonly home: CastHome;
  readonly frames?: number;
  readonly neutral?: number;
  /** The name tab's label. */
  readonly name: string;
  /** The name tab's fill. */
  readonly tab: string;
}

const COMMUNITY_CAST = {
  bramble: { home: "sunflower", name: "Bramble", tab: "#d6e88a" },
  brine: { home: "whirlpool", name: "Brine", tab: "#84ccf8" },
  clover: { home: "sunflower", name: "Clover", tab: "#8fd16a" },
  cog: { home: "andromeda", name: "Cog", tab: "#a8f0c0" },
  coral: { home: "whirlpool", name: "Coral", tab: "#f7b0c4" },
  dial: { home: "andromeda", name: "Dial", tab: "#d0d8ff" },
  family: { home: "whirlpool", name: "Whale family", tab: "#eadcff" },
  garnet: { home: "cartwheel", name: "Garnet", tab: "#c098cc" },
  grandma: { home: "core", name: "Grandma", tab: "#c498b0" },
  jasper: { home: "cartwheel", name: "Jasper", tab: "#f0b080" },
  lumen: { home: "andromeda", name: "Lumen", tab: "#fff484" },
  marlo: { home: "whirlpool", name: "Marlo", tab: "#bca4e8" },
  marsh: { home: "needle", name: "Marsh", tab: "#e0c79a" },
  mica: { home: "cartwheel", name: "Mica", tab: "#fcd068" },
  nectar: { home: "sunflower", name: "Nectar", tab: "#ffc2d6" },
  opal: { home: "cartwheel", name: "Opal", tab: "#f5a8d8" },
  patch: { home: "sunflower", name: "Patch", tab: "#d0c0a0" },
  quartz: { home: "cartwheel", name: "Quartz", tab: "#d8ccf8" },
  ripple: { home: "whirlpool", name: "Ripple", tab: "#a8f0c8" },
  rivet: { home: "sunflower", name: "Rivet", tab: "#ff9f6b" },
  saffron: { home: "sunflower", name: "Saffron", tab: "#ffc890" },
  sedge: { home: "needle", name: "Sedge", tab: "#9fcf9f" },
  // The settlements' greeter, unnamed: the tab reads the copy's role label.
  "settler-greeter": { home: "andromeda", name: "Settler", tab: "#e9e3da" },
  slate: { home: "cartwheel", name: "Slate", tab: "#a8c8b8" },
  willow: { home: "needle", name: "Willow", tab: "#d0a8e8" },
} as const;

/** Published chapter portraits, with their own sheet dimensions and neutral indices. */
const CHAPTER_CAST = {
  "blocking-pilot": { home: "cartwheel", name: "Pilot", tab: "#c7d63a" },
  "blurb-settler": { home: "phantom", name: "Blurbs", tab: "#b0c4ff" },
  dollop: { home: "phantom", name: "Dollop", tab: "#f2a6e6" },
  glim: { home: "andromeda", name: "Glim", tab: "#d898d0" },
  loom: { frames: 2, home: "needle", name: "Elder Loom", neutral: 1, tab: "#e9e3da" },
  pip: { frames: 3, home: "andromeda", name: "Pip", neutral: 1, tab: "#acbcff" },
  reed: { home: "needle", name: "Reed", tab: "#e8c8ec" },
  settler: { frames: 3, home: "andromeda", name: "Wick", neutral: 1, tab: "#e0b48e" },
} as const;

export const CAST: Readonly<Record<CastKey, CastMember>> = { ...COMMUNITY_CAST, ...CHAPTER_CAST };

/**
 * The conversation speakers who are cast: the community projects' thank-you speakers. The
 * Cartwheel station is the hub's voice, Quartz.
 */
export const SPEAKER_CAST: Readonly<Partial<Record<Speaker, CastKey>>> = {
  avi: "reed",
  blurbs: "blurb-settler",
  dollop: "dollop",
  elderLoom: "loom",
  glim: "glim",
  grower: "clover",
  lostPilot: "settler-greeter",
  marlo: "marlo",
  miner: "mica",
  pip: "pip",
  salvager: "patch",
  settlementGreeter: "settler-greeter",
  settler: "settler",
  station: "quartz",
  whaleFamily: "family",
  workshop: "rivet",
};

/** The story page speakers, by the name their pages give, who are cast. */
export const STORY_CAST: Readonly<Record<string, CastKey>> = {
  "Elder Loom": "loom",
  Grandma: "grandma",
  "Lost pilot": "settler-greeter",
  Pip: "pip",
  Wick: "settler",
};

/** Every cast sheet's one frame, which the manifests name `neutral`. */
const CAST_FRAMES = { frames: 1, neutral: 0 } as const;

/** A cast sheet's declared geometry; single-frame portraits keep the shared default. */
export function castFrames(key: CastKey): { frames: number; neutral: number } {
  const member = CAST[key];
  return {
    frames: member.frames ?? CAST_FRAMES.frames,
    neutral: member.neutral ?? CAST_FRAMES.neutral,
  };
}

export interface CastPortraitSheet {
  readonly frames: number;
  readonly url: string;
  /** A complete authored strip on a portrait page, measured in source pixels. */
  readonly crop?: {
    readonly height: number;
    readonly width: number;
    readonly x: number;
    readonly y: number;
  };
}

// These rows follow the selected compact and full manifests' top-to-bottom order.
const VERTICAL_CAST_PAGES: Readonly<Partial<Record<CastHome, readonly CastKey[]>>> = {
  cartwheel: ["garnet", "jasper", "mica", "opal", "quartz", "slate"],
  phantom: ["blurb-settler", "dollop"],
  sunflower: ["bramble", "clover", "nectar", "patch", "rivet", "saffron"],
  whirlpool: ["brine", "coral", "family", "marlo", "ripple"],
};

// The selected Andromeda and Needle manifests place whole authored strips.
// Each pair gives the [x, y] offsets in the compact and full pages.
type PortraitOrigin = readonly [x: number, y: number];
const PLACED_CAST: Readonly<
  Partial<Record<CastKey, readonly [compact: PortraitOrigin, full: PortraitOrigin]>>
> = {
  cog: [
    [0, 0],
    [0, 0],
  ],
  dial: [
    [23, 0],
    [33, 0],
  ],
  loom: [
    [0, 0],
    [0, 0],
  ],
  lumen: [
    [46, 0],
    [66, 0],
  ],
  marsh: [
    [0, 23],
    [0, 33],
  ],
  pip: [
    [69, 0],
    [0, 33],
  ],
  reed: [
    [23, 23],
    [33, 33],
  ],
  sedge: [
    [0, 46],
    [0, 66],
  ],
  settler: [
    [136, 0],
    [0, 66],
  ],
  willow: [
    [23, 46],
    [33, 66],
  ],
};

/** The same portrait source is used by flight chatter, interaction cards and Storybook. */
export function castPortrait(key: CastKey, compact: boolean): CastPortraitSheet {
  const { home } = CAST[key];
  const { frames } = castFrames(key);
  const height = compact ? 22 : 32;
  const row = VERTICAL_CAST_PAGES[home]?.indexOf(key) ?? -1;
  const origin =
    PLACED_CAST[key]?.[compact ? 0 : 1] ?? (row >= 0 ? [0, row * (height + 1)] : undefined);
  if (origin) {
    const [x, y] = origin;
    return {
      crop: { height, width: height * frames, x, y },
      frames,
      url: `/art/${home}/portraits/${home}-${compact ? "compact" : "full"}.png`,
    };
  }
  return { frames, url: castSheet(key, compact) };
}

/** A standalone authored strip, also used by the cast page producer. */
export function castSheet(key: CastKey, compact: boolean): string {
  const { home } = CAST[key];
  const folder = home === "core" ? "/art/portraits" : `/art/${home}/portraits`;
  return `${folder}/${key}${compact ? "-compact" : ""}.png`;
}
