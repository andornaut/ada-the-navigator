// Work done ahead of first contact, so the frame that first shows an enemy does none of it: the
// parts of the enemy kinds the region can spawn load one kind at a time, and the keyline
// silhouettes of the kinds in or near the flight are built a few each frame.
import { SPAWNER_POLICIES, spawnerStageAtDistance } from "../../data/spawnerCatalog.ts";
import type { GalaxyNumber } from "../../data/types.ts";

/**
 * `partBytes` is the most texture memory, as RGBA texels, that parts loaded ahead may hold.
 * `silhouetteShare` is the share of the idle silhouette allowance that silhouettes built ahead
 * may fill; the rest stays for what the flight draws. `everyMs` is how often the work is planned.
 */
export const AHEAD = {
  everyMs: 500,
  partBytes: 16 * 1024 * 1024,
  silhouetteShare: 0.5,
  silhouettes: { covered: 8, flight: 2 },
} as const;

/** The enemy kinds the region at `centerDistance` can spawn, escorts included, likeliest first. */
export function kindsAhead(galaxy: GalaxyNumber, centerDistance: number): readonly string[] {
  const { roster } = spawnerStageAtDistance(SPAWNER_POLICIES[galaxy], centerDistance);
  const kinds = [...roster]
    .sort((a, b) => b.weight - a.weight)
    .flatMap((entry) => [entry.archetype, ...(entry.escorts ? [entry.escorts.archetype] : [])]);
  return [...new Set<string>(kinds)];
}

/** What the scene gives this module. */
export interface AheadScene {
  /** Builds the frame's silhouette now; false when it cannot be built. */
  buildSilhouette(id: string): boolean;
  /** The texture ids of a kind's hull frames and loaded parts. */
  frames(kind: string): readonly string[];
  /** RGBA bytes of the silhouettes held. */
  heldSilhouetteBytes(): number;
  /** Whether the frame's silhouette is held. */
  holdsSilhouette(id: string): boolean;
  /** Whether keylines draw in this flight. */
  readonly keylined: boolean;
  /** Whether the loader is busy. */
  loading(): boolean;
  /** Starts loading a kind's parts; false when they are loaded, loading or not yet known. */
  loadParts(kind: string): boolean;
  /** The RGBA bytes of a kind's loaded part textures. */
  partBytes(kind: string): number;
  readonly silhouetteAllowance: number;
  /** RGBA bytes of the frame's silhouette, or 0 while its texture is not loaded at this scale. */
  silhouetteBytes(id: string): number;
}

interface AheadState {
  after: number;
  /** Kinds whose parts this module loaded. */
  loaded: Set<string>;
  /** Frames whose silhouettes are still to build. */
  pending: string[];
}

const states = new WeakMap<AheadScene, AheadState>();

/** The kinds the region can spawn, and the kinds of the flight's enemies. */
export interface AheadKinds {
  readonly present: readonly string[];
  readonly spawnable: readonly string[];
}

/**
 * One frame's share of the work. `kinds` is asked only when the work is planned; `covered` is
 * whether a jump covers the flight.
 */
export function workAhead(
  scene: AheadScene,
  kinds: () => AheadKinds,
  now: number,
  covered: boolean,
): void {
  let state = states.get(scene);
  if (!state) {
    state = { after: 0, loaded: new Set(), pending: [] };
    states.set(scene, state);
  }
  if (now >= state.after) {
    state.after = now + AHEAD.everyMs;
    const { loaded } = state;
    const { present, spawnable } = kinds();
    if (!scene.loading()) {
      const held = [...loaded].reduce((bytes, kind) => bytes + scene.partBytes(kind), 0);
      const next = held < AHEAD.partBytes && spawnable.find((kind) => scene.loadParts(kind));
      if (next) {
        loaded.add(next);
      }
    }
    state.pending = scene.keylined
      ? [...new Set([...present, ...spawnable])]
          .flatMap((kind) => scene.frames(kind))
          .filter((id) => scene.silhouetteBytes(id) > 0 && !scene.holdsSilhouette(id))
      : [];
  }
  if (state.pending.length === 0) {
    return;
  }
  let room = scene.silhouetteAllowance * AHEAD.silhouetteShare - scene.heldSilhouetteBytes();
  let builds = covered ? AHEAD.silhouettes.covered : AHEAD.silhouettes.flight;
  while (builds > 0 && state.pending.length > 0) {
    const id = state.pending.shift()!;
    const bytes = scene.silhouetteBytes(id);
    if (bytes === 0 || scene.holdsSilhouette(id)) {
      continue;
    }
    if (bytes > room) {
      state.pending = [];
      return;
    }
    if (scene.buildSilhouette(id)) {
      room -= bytes;
      builds--;
    }
  }
}
