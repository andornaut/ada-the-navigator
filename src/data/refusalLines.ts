/**
 * Astra's answer to each refused press in flight or on the maps, by case (gameplay/player-copy.md
 * "Refusal lines"). Each refusal draws a variant other than the last shown for its case.
 */
export const REFUSAL_LINES = {
  /** Another interaction already open. */
  busy: ["One thing at a time. Let's finish this first."],
  /** Travel here while carrying a delivery. */
  carrying: [
    "Let's deliver this first, then we can jump.",
    "Someone's waiting for this cargo. Let's drop it off first.",
  ],
  /** Use, Dock, Travel here, Galaxies or Earth while Ada is in danger. */
  danger: [
    "They're still on us. Let's deal with them first.",
    "Drones on our tail. Lose them or take them out, then we'll stop.",
    "Let's clear these attackers before we stop.",
    "Break away from the fight first. Then we can stop.",
  ],
  /** Required guards still near the place. */
  guarded: [
    "Those guards won't let us near. Let's clear them first.",
    "The guards are still out there. Let's deal with them, then dock.",
  ],
  /** A locked galaxy on the galaxy map. */
  locked: ["My memory of that galaxy isn't back yet. Let's keep helping here."],
  /** A locked galaxy that a visit home unlocks. */
  lockedHome: ["My memory of that galaxy isn't back yet. Let's go home to Earth first."],
  /** Outside Talk range. */
  range: ["We're a bit far out. Let's fly closer.", "Closer, Ada. We're not in range yet."],
  /** Travel here while towing. */
  towing: [
    "Let's get this craft to safety first.",
    "A jump would leave this craft behind. Let's tow it home first.",
  ],
} as const satisfies Readonly<Record<string, readonly [string, ...string[]]>>;

export type RefusalCase = keyof typeof REFUSAL_LINES;

/**
 * The variant to show: uniform over the case's lines other than `last`, from `roll` in [0, 1).
 */
export function refusalVariant(count: number, last: number | undefined, roll: number): number {
  const excluded = last !== undefined && last < count && count > 1;
  const index = Math.min(
    Math.floor(roll * (excluded ? count - 1 : count)),
    count - (excluded ? 2 : 1),
  );
  return excluded && index >= last ? index + 1 : index;
}
