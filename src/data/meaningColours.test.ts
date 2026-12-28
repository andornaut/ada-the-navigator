import { srgbToLinear } from "@andornaut/art-kit/build/colour";
import { describe, expect, it } from "vitest";

import SPACE_PALETTE from "../../public/art/space-palette.json" with { type: "json" };
import { CAST, type CastHome } from "./cast.ts";
import { TASK_COLORS } from "./taskCategories.ts";
import { COLOURS, UNLISTED_COLOURS } from "./uiColours.ts";
import { UPGRADE_TIER_COLOURS } from "./upgradeTiers.ts";

// The colour distance rule (art/ui-theme.md "Meaning colours" and "Name tabs"): Lab dE76, CIE
// 1976, on sRGB with the D65 white.
const MINIMUM = 15;

function lab(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [value >> 16, value >> 8, value].map((channel) =>
    srgbToLinear({ range: "byte" }, channel & 255),
  ) as [number, number, number];
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE(first: string, second: string): number {
  const [l1, a1, b1] = lab(first);
  const [l2, a2, b2] = lab(second);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

const lower = (hex: string) => hex.toLowerCase();
const space = SPACE_PALETTE.colors;

/**
 * Each meaning's tokens, which all name its one colour, and its declared family variants. The
 * members of one family are exempt from each other.
 */
const MEANINGS: Readonly<
  Record<string, { readonly tokens: readonly string[]; readonly variants?: readonly string[] }>
> = {
  Achievement: {
    tokens: [UNLISTED_COLOURS.achievementAccent],
    variants: [UNLISTED_COLOURS.achievementPanel, UNLISTED_COLOURS.achievementText],
  },
  Ada: { tokens: [COLOURS.adaBlue, space.shipHardpoint], variants: [COLOURS.shieldDelay] },
  Ammo: { tokens: [space.ammo] },
  "Archie's fleet": { tokens: [COLOURS.archieTab, space.obstacle] },
  Astra: { tokens: [COLOURS.astraTab, SPACE_PALETTE.inBetween.shimmer] },
  "Block and danger": {
    tokens: [COLOURS.refusalRed, space.threat],
    variants: [COLOURS.shieldLowPeak, COLOURS.shieldLowPanel],
  },
  "Generic target": { tokens: [TASK_COLORS.generic, COLOURS.cream] },
  Holodisk: { tokens: [COLOURS.holodisk] },
  Jobs: { tokens: [COLOURS.jobOrange, TASK_COLORS.job] },
  "Map selection": { tokens: [UNLISTED_COLOURS.mapSelection] },
  "Needle gate, caution": { tokens: [COLOURS.needleGateCaution] },
  "Needle gate, go": { tokens: [COLOURS.needleGateGo] },
  Ore: { tokens: [COLOURS.oreTick] },
  "Point of interest": { tokens: [UNLISTED_COLOURS.mapPointOfInterest, space.pointOfInterest] },
  Projects: { tokens: [TASK_COLORS.project] },
  Stardust: { tokens: [COLOURS.stardustTick] },
  Story: { tokens: [TASK_COLORS.story, space.active] },
  Tow: { tokens: [COLOURS.towSteel] },
  "Upgrade tier 2": { tokens: [UPGRADE_TIER_COLOURS[2]] },
  "Upgrade tier 3": { tokens: [UPGRADE_TIER_COLOURS[3]] },
  "Upgrade tier 5": { tokens: [UPGRADE_TIER_COLOURS[5]] },
  "Weapon signal": { tokens: [space.weapon] },
};

// The exempt pairs, each under 15 for its stated reason.
const EXEMPT = [
  [UNLISTED_COLOURS.achievementAccent, COLOURS.oreTick],
  [space.weapon, COLOURS.stardustTick],
  [COLOURS.towSteel, space.pointOfInterest],
].map((pair) => pair.map(lower).sort().join(" "));

describe("meaning colours", () => {
  it("names each meaning's one colour in every token that carries it", () => {
    for (const [meaning, { tokens }] of Object.entries(MEANINGS)) {
      expect(new Set(tokens.map(lower)), meaning).toHaveLength(1);
    }
  });

  it(`keeps colours of different meanings ${MINIMUM} or more apart in Lab dE76`, () => {
    const families = Object.entries(MEANINGS).map(([meaning, { tokens, variants = [] }]) => ({
      colours: [...new Set([...tokens, ...variants].map(lower))],
      meaning,
    }));
    const close: string[] = [];
    for (const [index, first] of families.entries()) {
      for (const second of families.slice(index + 1)) {
        for (const a of first.colours) {
          for (const b of second.colours) {
            const pair = [a, b].sort().join(" ");
            if (!EXEMPT.includes(pair) && deltaE(a, b) < MINIMUM) {
              close.push(`${first.meaning} ${a} and ${second.meaning} ${b}`);
            }
          }
        }
      }
    }
    expect(close).toEqual([]);
  });

  it("keeps each exempt pair under the rule, so the exemption is still needed", () => {
    for (const pair of EXEMPT) {
      const [a, b] = pair.split(" ") as [string, string];
      expect(deltaE(a, b), pair).toBeLessThan(MINIMUM);
    }
  });
});

describe("name tabs", () => {
  // The speakers who show in every galaxy (`core`), and each cast member in its `home`.
  const core: Readonly<Record<string, string>> = {
    Ada: COLOURS.adaBlue,
    "Admiral Archie": COLOURS.archieTab,
    Astra: COLOURS.astraTab,
    Dad: COLOURS.dadTab,
    Mom: COLOURS.momTab,
    Penny: COLOURS.jobOrange,
    "Unknown voice": COLOURS.supporting,
    ...Object.fromEntries(
      Object.values(CAST)
        .filter(({ home }) => home === "core")
        .map(({ name, tab }) => [name, tab]),
    ),
  };
  const galaxies = [...new Set(Object.values(CAST).map(({ home }) => home))].filter(
    (home): home is Exclude<CastHome, "core"> => home !== "core",
  );
  const tabs = (galaxy: CastHome): Readonly<Record<string, string>> => ({
    ...core,
    ...Object.fromEntries(
      Object.values(CAST)
        .filter(({ home }) => home === galaxy)
        .map(({ name, tab }) => [name, tab]),
    ),
  });
  const reserved: Readonly<Record<string, string>> = {
    "Ada blue": COLOURS.adaBlue,
    "Stardust gold": COLOURS.stardustTick,
    "job orange": TASK_COLORS.job,
    "project lavender": TASK_COLORS.project,
    "refusal red": COLOURS.refusalRed,
    "story teal": TASK_COLORS.story,
  };

  it("counts Grandma among the speakers in every galaxy", () => {
    expect(core).toHaveProperty("Grandma");
    expect(galaxies.length).toBeGreaterThan(0);
  });

  it(`keeps every tab ${MINIMUM} or more from each reserved colour but its own`, () => {
    const every = {
      ...core,
      ...Object.fromEntries(Object.values(CAST).map(({ name, tab }) => [name, tab])),
    };
    const close: string[] = [];
    for (const [name, tab] of Object.entries(every)) {
      for (const [colourName, colour] of Object.entries(reserved)) {
        if (lower(tab) !== lower(colour) && deltaE(tab, colour) < MINIMUM) {
          close.push(`${name} ${tab} and ${colourName}`);
        }
      }
    }
    expect(close).toEqual([]);
  });

  it.each(galaxies)(`keeps the tabs that can show in %s ${MINIMUM} or more apart`, (galaxy) => {
    const entries = Object.entries(tabs(galaxy));
    const close: string[] = [];
    for (const [index, [first, a]] of entries.entries()) {
      for (const [second, b] of entries.slice(index + 1)) {
        if (deltaE(a, b) < MINIMUM) {
          close.push(`${first} ${a} and ${second} ${b}`);
        }
      }
    }
    expect(close).toEqual([]);
  });
});
