// The highest ink of each loop and turning craft that a target pin or Use callout stands above
// (art/destinations.md "Placement"), so the pin holds one height while the art animates.

/**
 * Loops by name, each with its highest ink over all of its frames, as a fraction of the frame
 * height from its upper edge (artTops.test.ts derives them from Art's sheets). Listed are the
 * loops whose frames reach different heights: a whale's swim at its fixed heading, the guided
 * calf and each craft over every heading, and the strips.
 */
export const LOOP_TOPS: Readonly<Record<string, number>> = {
  "craft-avipracticeglider": 0.2079,
  "craft-barge": 0.2529,
  "craft-beacontender": 0.1558,
  "craft-blocker": 0.177,
  "craft-buoytender": 0.1883,
  "craft-courierrunner": 0.27,
  "craft-crane": 0.1875,
  "craft-driller": 0.1841,
  "craft-glider": 0.2642,
  "craft-grower": 0.1916,
  "craft-loomship": 0.1682,
  "craft-miner": 0.1611,
  "craft-pip": 0.2701,
  "craft-reed": 0.184,
  "craft-salvager": 0.1169,
  "craft-stranded-courier": 0.2375,
  "craft-stranded-current-skimmer": 0.165,
  "craft-stranded-glider": 0.2783,
  "craft-stranded-hauler": 0.1695,
  "craft-stranded-needle-pod": 0.2238,
  "craft-stranded-ore-pod": 0.1055,
  "craft-stranded-scrap-barge": 0.2267,
  "craft-stranded-seed-pod": 0.08,
  "craft-stranded-traveler-pod": 0.0675,
  "craft-stranded-whirlpool-pod": 0.1305,
  "craft-student": 0.277,
  "craft-trainee": 0.2317,
  "craft-tug": 0.15,
  "craft-visitor1": 0.2192,
  "craft-visitor2": 0.2192,
  "craft-voronguide": 0.1625,
  holodisk: 0.0275,
  "landmark-eddy": 0.02,
  "whale-adult-6": 0.3337,
  "whale-calf": 0.1437,
  "whale-whale-4": 0.1735,
  "whale-youngCalf-7": 0.3225,
};

const LOOP =
  /^(whale-calf)-\d+-\d+$|^(whale-\w+-\d+)-\d+$|^(craft-.+?)-\d+(?:-[ab])?$|^(landmark-.+)-[a-d]$/u;

/** The loop a frame's texture belongs to: its own key for a strip, which one texture holds. */
export function frameLoop(key: string): string {
  return LOOP.exec(key)?.slice(1).find(Boolean) ?? key;
}

/** The highest ink of a frame's loop as a fraction of its height, for a loop that has one. */
export function loopTop(key: string): number | undefined {
  return LOOP_TOPS[frameLoop(key)];
}
