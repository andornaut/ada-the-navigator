// The upgrade tier colours (art/controls.md "Weapon level"): a level reached by an upgrade reads in
// one colour on its pips and its item notice: blue at level 2, purple at levels 3 and 4, and gold at
// level 5. Level 1 has none. Ada's jets have their own colours per Engine level (art/ship.md "Speed jets").
export const UPGRADE_TIER_COLOURS = { 2: "#4c8cff", 3: "#a66bff", 5: "#ffd700" } as const;

/** An upgrade level's tier colour, or null at level 1; past 5, level 5's. */
export function tierColour(level: number): string | null {
  if (level >= 5) {
    return UPGRADE_TIER_COLOURS[5];
  }
  if (level >= 3) {
    return UPGRADE_TIER_COLOURS[3];
  }
  return level >= 2 ? UPGRADE_TIER_COLOURS[2] : null;
}
