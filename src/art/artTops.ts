// The highest ink of each loop and turning craft that a target pin or Use callout stands above
// (art/destinations.md "Placement"), so the pin holds one height while the art animates.

/**
 * Loops by name, each with its highest ink over all of its frames, as a fraction of the frame
 * height from its upper edge (artTops.test.ts derives them from Art's sheets). Listed are the
 * loops whose frames reach different heights: a whale's swim at its fixed heading, the guided
 * calf and each craft over every heading, and the strips.
 */
export const LOOP_TOPS: Readonly<Record<string, number>> = {
  "craft-avipracticeglider": 0.0738,
  "craft-barge": 0.1944,
  "craft-beacontender": 0.2116,
  "craft-blocker": 0.1075,
  "craft-buoytender": 0.2569,
  "craft-courierrunner": 0.0275,
  "craft-crane": 0.1585,
  "craft-driller": 0.2179,
  "craft-glider": 0.2642,
  "craft-glim": 0.0906,
  "craft-grower": 0.2609,
  "craft-loomship": 0.1096,
  "craft-miner": 0.1889,
  "craft-pip": 0.0346,
  "craft-reed": 0.184,
  "craft-salvager": 0.2258,
  "craft-stranded-courier": 0.0346,
  "craft-stranded-current-skimmer": 0.1726,
  "craft-stranded-glider": 0.2783,
  "craft-stranded-hauler": 0.1941,
  "craft-stranded-needle-pod": 0.2238,
  "craft-stranded-ore-pod": 0.1055,
  "craft-stranded-scrap-barge": 0.2267,
  "craft-stranded-seed-pod": 0.118,
  "craft-stranded-traveler-pod": 0.0675,
  "craft-stranded-whirlpool-pod": 0.1305,
  "craft-student": 0.215,
  "craft-trainee": 0.13,
  "craft-tug": 0.196,
  "craft-visitor1": 0.1923,
  "craft-visitor2": 0.2491,
  "craft-voronguide": 0.2259,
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
