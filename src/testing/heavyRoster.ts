import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import {
  type EnemyDefinition,
  enemyDefinition,
  PHANTOM_FLAGSHIP_ID,
} from "../data/enemyCatalog.ts";
import { capitalProfile, PLATFORM_SIGNATURE } from "../data/enemySignatures.ts";
import { ROUTE, ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";

export interface HeavyRosterEntry {
  readonly archetype: EnemyActorKind;
  readonly definition: EnemyDefinition;
  readonly galaxy: GalaxyNumber;
  readonly id: string;
  readonly name: string;
}

/** Each galaxy's boss, the flagship in Phantom. */
const BOSSES: Readonly<Record<GalaxyNumber, string>> = {
  1: SUNFLOWER_CAPITAL_BOSS.id,
  2: CARTWHEEL_CLAIM.id,
  3: WHIRLPOOL_CAPITAL_BOSS.id,
  4: NEEDLE_CADENCE.id,
  5: ANDROMEDA_REDACT.id,
  6: PHANTOM_FLAGSHIP_ID,
};

/**
 * Every ship with weapon hardpoints, by galaxy: its boss, an ordinary capital of each profile, a
 * frigate, both platform variants and, where they appear, a hostile station.
 */
export function heavyRoster(): HeavyRosterEntry[] {
  return ROUTE.flatMap((galaxy) => {
    const position = ROUTE_POSITION[galaxy];
    const entry = (
      archetype: EnemyActorKind,
      id: string,
      definition = enemyDefinition(galaxy, archetype, id),
    ): HeavyRosterEntry => ({
      archetype,
      definition,
      galaxy,
      id,
      name: `${galaxy} ${archetype} ${id}`,
    });
    const capitals = new Map(
      Array.from({ length: 16 }, (_, index) => `capital:${index}`).map((id) => [
        capitalProfile(position, id),
        id,
      ]),
    );
    return [
      entry("capital", BOSSES[galaxy]),
      ...[...capitals.values()].map((id) => entry("capital", id)),
      entry("frigate", "frigate:0"),
      ...PLATFORM_SIGNATURE.variants.map((weapon) =>
        entry(
          "platform",
          `platform:${weapon}`,
          enemyDefinition(galaxy, "platform", "", undefined, undefined, weapon),
        ),
      ),
      ...(position >= 4 ? [entry("hostileStation", "station:0")] : []),
    ];
  });
}
