import type { EnemyActorKind } from "./enemyActors.ts";

// Edge markers (gameplay/rules.md "Space encounters and feedback"): where off-screen enemies,
// heavies, route guards and stations are, at the game area's edge.

/** Marker kinds retain each actor's native identity. */
export type EdgeMarkerKind = "enemy" | "guard" | "heavy" | "hostileStation" | "station";

/** A galaxy's fighting boss: the one the story needs beaten, or an optional one. */
export type BossMarkerKind = "optionalBoss" | "storyBoss";

export const EDGE_MARKERS = {
  /**
   * The marker's outermost drawn pixel, its light-field outline included, sits this far inside
   * the safe game area (safeGameArea).
   */
  gap: 1,
} as const;

/**
 * The threat discs in logical px (art/space-palette.md "Threat discs"): a filled disc for an
 * identified enemy, heavy or guard, in the space palette's threat, the guard's with an ink bar
 * across its centre. A field with foreground edges, every galaxy's, outlines each in ink
 * (lightField.markerOutline); the guard's bar adds none. A boss is the heavy's disc with an ink X
 * of two `cross` strokes, inside an ink line, a `ring` in its kind's colour and a second ink line,
 * the same on every field. Every other marker, a hostile station's
 * included, is a target badge: its Map chip with a pointer (ui/layout/pennyMarkers.ts).
 */
const BOSS_GLYPH = { cross: { height: 2, width: 7 }, disc: 12, line: 1, ring: 1 } as const;
export const EDGE_MARKER_GLYPHS = {
  enemy: { disc: 6 },
  guard: { bar: { height: 2, width: 7 }, disc: 12 },
  heavy: { disc: 12 },
  optionalBoss: BOSS_GLYPH,
  storyBoss: BOSS_GLYPH,
} as const;
export type ThreatDiscKind = keyof typeof EDGE_MARKER_GLYPHS;

/**
 * How far in from the game area's edge a threat disc's centre sits: half its disc, plus the
 * `outline` drawn around it (0 on a field without foreground edges), plus EDGE_MARKERS.gap.
 */
export function edgeMarkerInset(
  outline: number,
  kind: Exclude<ThreatDiscKind, BossMarkerKind>,
): number {
  return EDGE_MARKER_GLYPHS[kind].disc / 2 + outline + EDGE_MARKERS.gap;
}

/**
 * The kind an enemy's marker takes while it still blocks a route, in place of its archetype's:
 * a heavy guarding a route is a guard until it is disabled.
 */
export const BLOCKING_MARKER_KINDS: Readonly<Partial<Record<EdgeMarkerKind, EdgeMarkerKind>>> = {
  heavy: "guard",
};

/** Each enemy archetype's kind: the large ships are heavies, every other enemy an enemy. */
export const ENEMY_MARKER_KINDS: Readonly<Record<EnemyActorKind, EdgeMarkerKind>> = {
  capital: "heavy",
  fighter: "enemy",
  frigate: "heavy",
  hostileStation: "hostileStation",
  interceptor: "enemy",
  platform: "heavy",
  retaliator: "enemy",
  swarm: "enemy",
};
