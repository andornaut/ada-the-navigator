import { fromScreen } from "../lib/index.ts";
import type { GalaxyNumber, Vec } from "./types.ts";

export type StoryShipId = "miner" | "visitor-1" | "visitor-2" | "blocker";
export type StorySceneId = "blocked" | "docking";

/** A scripted path: hub-relative points, each reached `at` seconds into the scene. */
export type StoryPath = readonly (Vec & { readonly at: number })[];

export interface StoryScene {
  readonly duration: number;
  /** The dialogue line that follows when the scene ends. */
  readonly line: string;
  readonly paths: Readonly<Partial<Record<StoryShipId, StoryPath>>>;
}

/**
 * Art's craft for each story ship (art/cartwheel.md "Story craft"), drawn from the manifest's
 * `craft-{craft}-{k}` frames. The blocking pilot's design is not final, so its craft name is
 * the one place to swap it.
 */
export const STORY_SHIP_CRAFT: Readonly<Record<StoryShipId, string>> = {
  blocker: "blocker",
  miner: "miner",
  "visitor-1": "visitor1",
  "visitor-2": "visitor2",
};

/**
 * Art's mooring buoy (art/friendly-redesign.md "Stage 1 output") in frame px: the frame, its
 * pivot at the float's centre, its display scale and the three arm cleats with their outward
 * screen directions. The scene draws the manifest entry; these values place the moored craft.
 */
export const MOORING_BUOY = {
  displayScale: 0.4375,
  frame: { height: 80, width: 112 },
  moorings: {
    back: { outward: [0.421, -0.907], x: 68.341, y: 12.623 },
    left: { outward: [-0.988, 0.153], x: 9.944, y: 46.339 },
    right: { outward: [0.866, 0.5], x: 89.716, y: 58.679 },
  },
  pivot: { x: 0.5, y: 0.5875 },
} as const;

/** Half the room a story craft is placed with, a little over the miner's 59.5 display px frame. */
export const STORY_DRAWN_HALF = 31.5;

/** A craft moored `gap` display px beyond a buoy's arm tip, along the arm. */
function moored(buoy: Vec, tip: keyof typeof MOORING_BUOY.moorings, gap: number): Vec {
  const { displayScale, frame, moorings, pivot } = MOORING_BUOY;
  const arm = moorings[tip];
  const length = Math.hypot(arm.outward[0], arm.outward[1]);
  const at = fromScreen({
    x: (arm.x - pivot.x * frame.width) * displayScale + (arm.outward[0] / length) * gap,
    y: (arm.y - pivot.y * frame.height) * displayScale + (arm.outward[1] / length) * gap,
  });
  return { x: buoy.x + at.x, y: buoy.y + at.y };
}

/** How far from the hub the regulars wait between scenes (gameplay/rules.md). */
export const HOLDING_DISTANCE = 900;

/** The hub-relative holding point in a screen direction, at the holding distance. */
function holdingPoint(across: number, down: number): Vec {
  const way = fromScreen({ x: across, y: down });
  const size = Math.hypot(way.x, way.y);
  return { x: (way.x / size) * HOLDING_DISTANCE, y: (way.y / size) * HOLDING_DISTANCE };
}

/** The miner's buoy to the screen left of the hub and the visitors' to its right. */
const BUOYS = { miner: holdingPoint(-1, 0), visitors: holdingPoint(1, 0) };
const MINER = moored(BUOYS.miner, "left", 22);
const VISITOR_1 = moored(BUOYS.visitors, "left", 14);
const VISITOR_2 = moored(BUOYS.visitors, "back", 14);

/**
 * The hub's frame px to display px: the 0.4375 display scale times the hub scale 1.25
 * (art/destinations.md "Scale").
 */
const HUB_DISPLAY_SCALE = 0.4375 * 1.25;

/**
 * The hub's two berths (art/station-redesign.md "Pivots, docks and berths") as world offsets
 * from its pivot: frame px from the 360 by 288 px frame's pivot (0.5, 0.58333), at the hub's
 * display scale. They are the large wheel's rim at its screen left and right.
 */
const at = (x: number, y: number) =>
  fromScreen({ x: (x - 180) * HUB_DISPLAY_SCALE, y: (y - 168) * HUB_DISPLAY_SCALE });
const HUB_BERTHS = { left: at(26.592, 168), right: at(333.408, 168) };

/** A dock at its frame px, facing into it: opposite its outward screen direction, in world. */
function dock(x: number, y: number, outward: readonly [number, number]): StoryDock {
  const out = fromScreen({ x: outward[0], y: outward[1] });
  const size = Math.hypot(out.x, out.y);
  return { at: at(x, y), heading: { x: -out.x / size, y: -out.y / size } };
}

/**
 * Where a docked story ship stands and the unit world heading it faces. A moored one waits at
 * its buoy facing the hub, with no berth to meet.
 */
export interface StoryDock {
  readonly at: Vec;
  readonly heading: Vec;
  readonly moored?: true;
  /** Extra world clearance between the rendered nose and the berth. */
  readonly standOff?: number;
  /** The final straight approach starts this far outside the docked pivot. */
  readonly approach?: { readonly at: number; readonly distance: number };
}

/**
 * The hub's two berths and the second docking bay's berth on the hub's frame
 * (art/station-redesign.md "Pivots, docks and berths"), each with its outward screen direction.
 * The bay stands off the large wheel's rim at 0 degrees, the lower right on screen.
 */
const DOCKS = {
  bay: {
    ...dock(346.277, 264, [0.866, 0.5]),
    approach: { at: 7.5, distance: 50 },
    standOff: 7,
  },
  left: dock(26.592, 168, [-1, 0]),
  right: dock(333.408, 168, [1, 0]),
} as const;

/** Values by heading that are the same for opposite headings. */
function bothWays(half: readonly number[]): readonly number[] {
  return [...half, ...half];
}

/**
 * Each regular's nose distance in world units by drawn heading, from its craft's jets file
 * (art/cartwheel.md "Nose").
 */
export const STORY_NOSES: Readonly<Record<Exclude<StoryShipId, "blocker">, readonly number[]>> = {
  miner: bothWays([13.564, 14.232, 14.5, 14.232, 13.564, 12.86, 12.557, 12.86]),
  "visitor-1": bothWays([14.851, 15.583, 15.876, 15.583, 14.851, 14.081, 13.749, 14.081]),
  "visitor-2": bothWays([13.797, 14.477, 14.75, 14.477, 13.797, 13.082, 12.774, 13.082]),
};

/** Without the second bay the second visitor has no berth and waits at its buoy. */
const VISITOR_2_MOORED: StoryDock = {
  at: VISITOR_2,
  heading: (() => {
    const size = Math.hypot(VISITOR_2.x, VISITOR_2.y);
    return { x: -VISITOR_2.x / size, y: -VISITOR_2.y / size };
  })(),
  moored: true,
};

/**
 * Cartwheel's story ships (gameplay/rules.md): the miner, two regular visitors and the
 * blocking pilot. Between scenes the miner and the visitors wait moored at two buoys at the
 * holding distance, on different sides of the hub and out of its docked view, facing it; each buoy
 * is its group's story destination and has ore rocks round it. Each scene moves its ships along scripted
 * paths, then its line plays. Ships that dock stay docked: the miner at the left berth and the
 * first visitor at the right; the second visitor waits at its buoy until the second docking bay
 * is funded, then docks at the bay's berth.
 * Values are provisional tuning in world units and seconds.
 */
export const CARTWHEEL_STORY_SHIPS: {
  readonly buoys: Readonly<Record<"miner" | "visitors", Vec>>;
  readonly destinations: Readonly<Record<"miner" | "visitors", Vec>>;
  /** Where each regular stays docked after the docking scene, without and with the bay. */
  readonly docked: Readonly<
    Record<"bay" | "hub", Readonly<Record<Exclude<StoryShipId, "blocker">, StoryDock>>>
  >;
  readonly hold: Readonly<Record<Exclude<StoryShipId, "blocker">, Vec>>;
  readonly scenes: Readonly<Record<StorySceneId, StoryScene>>;
  /** The story stage from which the waiting ships are at the hub. */
  readonly dockedStage: number;
  readonly galaxy: GalaxyNumber;
  /** How far behind the docked miner the pilot of the friends' story waits. */
  readonly queued: number;
  /** The story destination the waiting ships hold beside, which stands for them on the Map. */
  readonly station: string;
} = {
  buoys: BUOYS,
  destinations: BUOYS,
  docked: {
    bay: { miner: DOCKS.left, "visitor-1": DOCKS.right, "visitor-2": DOCKS.bay },
    hub: { miner: DOCKS.left, "visitor-1": DOCKS.right, "visitor-2": VISITOR_2_MOORED },
  },
  dockedStage: 5,
  galaxy: 2,
  hold: { miner: MINER, "visitor-1": VISITOR_1, "visitor-2": VISITOR_2 },
  queued: 48,
  scenes: {
    // The blocking pilot cuts across the miner's approach and the miner turns away.
    blocked: {
      duration: 9.5,
      line: "firstDeposit",
      paths: {
        blocker: [
          { at: 0, x: -580, y: -140 },
          { at: 4.4, x: -80, y: 110 },
          { at: 6.4, x: 60, y: 330 },
          { at: 9.5, x: 500, y: 900 },
        ],
        miner: [
          { at: 0, ...MINER },
          { at: 4, x: -95, y: 95 },
          { at: 4.8, x: -125, y: 110 },
          { at: 9.5, ...MINER },
        ],
      },
    },
    // The regulars meet below the hub, fly in together and dock; the blocking pilot flies off.
    docking: {
      duration: 10,
      line: "approach",
      paths: {
        blocker: [
          { at: 0, x: 240, y: -200 },
          { at: 2, x: 300, y: -260 },
          { at: 10, x: 1300, y: -900 },
        ],
        miner: [
          { at: 0, ...MINER },
          { at: 3.5, x: 80, y: 130 },
          { at: 8.5, ...HUB_BERTHS.left },
        ],
        "visitor-1": [
          { at: 0, ...VISITOR_1 },
          { at: 3.5, x: 70, y: 160 },
          { at: 8.5, ...HUB_BERTHS.right },
        ],
        "visitor-2": [
          { at: 0, ...VISITOR_2 },
          { at: 3.5, x: 120, y: 100 },
          { at: 8.5, ...HUB_BERTHS.right },
        ],
      },
    },
  },
  station: "hub",
};
