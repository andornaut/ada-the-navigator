import { enemyDefinition, escortTuning } from "../data/enemyCatalog.ts";
import { spacingRadius } from "../data/enemySpacing.ts";
import { enemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import { ROUTE_POSITION, type RoutePosition } from "../data/galaxies.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { createEnemy } from "./ai/index.ts";
import type { SpaceObject } from "./types.ts";

export const FRIGATE_ESCORT_ROLE = "frigateEscort";

export function requiredFrigateEscortId(leaderId: string, index: number): string {
  return `${leaderId}:escort:${index}`;
}

export function isRequiredFrigateEscortId(leaderId: string, id: string): boolean {
  const index = Number(id.split(":").at(-1));
  return (
    Number.isSafeInteger(index) && index >= 0 && id === requiredFrigateEscortId(leaderId, index)
  );
}

/** An escort's station at `phase`, the escort station gap beyond its leader's spacing radius. */
export function frigateEscortStation(
  position: RoutePosition,
  leader: SpaceObject,
  phase: number,
): Vec {
  const radius = leader.enemy ? spacingRadius(position, leader.enemy) : leader.radius;
  const gap = radius + escortTuning.stationGap;
  return { x: leader.x + Math.cos(phase) * gap, y: leader.y + Math.sin(phase) * gap };
}

/** A leader's `count` fighter escorts on stations spread evenly around it, the first abeam. */
export function createFrigateEscorts(
  context: {
    count: number;
    galaxy: GalaxyNumber;
    id: (index: number) => string;
    packId: string;
    persistent: boolean;
    shipRadius: number;
  },
  leader: SpaceObject,
): SpaceObject[] {
  return Array.from({ length: context.count }, (_, index) => {
    const id = context.id(index);
    const phase = Math.PI / 2 + (2 * Math.PI * index) / context.count;
    const point = frigateEscortStation(ROUTE_POSITION[context.galaxy], leader, phase);
    const weaponLevel = enemyWeaponLevel(context.galaxy);
    const definition = enemyDefinition(context.galaxy, "fighter", id, weaponLevel);
    return {
      ...point,
      enemy: createEnemy(
        definition,
        {
          archetype: "fighter",
          escortOf: leader.id,
          id,
          packId: context.packId,
          phase,
          weaponLevel,
        },
        point,
      ),
      hp: definition.hp,
      id,
      kind: "enemy",
      persistent: context.persistent,
      radius: context.shipRadius * definition.sizeRatio,
      role: FRIGATE_ESCORT_ROLE,
    };
  });
}
