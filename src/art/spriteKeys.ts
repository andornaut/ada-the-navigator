// Keys for the scene's object sprites. An extra sprite (a flash, a beacon, a composed craft's
// part, a landmark layer, the hub's bay overlay, buoys and story craft) keeps its owner's id
// before SPRITE_PART_SEPARATOR, so it lives exactly as long as its owner's flight object. Every
// object sprite key is built here; object ids are printable ASCII, and the separator is not.

/**
 * Joins an owner's id and a part's name in a sprite key: the unit separator (U+001F), a control
 * character that no text the UI sets holds.
 */
export const SPRITE_PART_SEPARATOR = "\u001F";

/** The flight object an object sprite belongs to. */
export function spriteOwner(key: string): string {
  const mark = key.indexOf(SPRITE_PART_SEPARATOR);
  return mark < 0 ? key : key.slice(0, mark);
}

/**
 * An extra sprite drawn for an owner, such as the hub's bay or a craft's hardpoint. `owner` may
 * itself be a part key, whose first owner stays the sprite's owner.
 */
export function partKey(owner: string, part: string): string {
  return `${owner}${SPRITE_PART_SEPARATOR}${part}`;
}

/** The sprite keys whose owner is no longer a flight object, which the update destroys. */
export function staleSpriteKeys(activeIds: ReadonlySet<string>, keys: Iterable<string>): string[] {
  return [...keys].filter((key) => !activeIds.has(spriteOwner(key)));
}

/** The holodisk's beacon sprite. */
export function beaconKey(holodisk: string): string {
  return partKey(holodisk, "beacon");
}

/** A destroyed object's destruction flash. */
export function flashKey(id: string): string {
  return partKey(id, "flash");
}

/** The hub's second docking bay overlay. */
export function hubBayKey(hub: string): string {
  return partKey(hub, "bay");
}

/** One of the hub's mooring buoy groups. */
export function hubBuoyKey(hub: string, group: string): string {
  return partKey(hub, `buoy:${group}`);
}

/** A story craft around the hub. */
export function hubStoryKey(hub: string, ship: string): string {
  return partKey(hub, `story:${ship}`);
}
