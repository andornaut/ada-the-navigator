import type { Vec } from "../../../data/types.ts";

/**
 * One escort type available to an enemy group. Escorts count toward
 * neither the local budget nor the archetype limit.
 */
export interface EscortTarget {
  readonly archetype: string;
  readonly kind: string;
  /** Inclusive count range for the whole group's escort complement. */
  readonly groupSize: readonly [least: number, most: number];
  readonly radius: number;
  /**
   * Minimum ring radius, widened so escorts clear the group and each other.
   */
  readonly ring: number;
  readonly weight: number;
}

/** Some groups gather beside the nearest region site of a named kind, such as an ore field. */
export interface GatherTarget {
  /** Distance from the site's centre to the group's anchor, at a seeded angle. */
  readonly distance: number;
  /** Farthest a site may lie from the group's seeded anchor. */
  readonly reach: number;
  /** Chance that a group with a site in reach gathers there. */
  readonly share: number;
  readonly site: string;
}

/** Enemy groups of one archetype, as a mean group count per chunk. */
export interface EnemyTarget {
  readonly density: number;
  /** The weighted options for the group's single escort complement. */
  readonly escorts?: readonly EscortTarget[];
  readonly gather?: GatherTarget;
  /** Inclusive member count range of one group. */
  readonly groupSize: readonly [number, number];
  /** The archetype, which also names the target. */
  readonly kind: string;
  /**
   * A member's footprint radius by its group's identity key and its index on the
   * line, at most `radius`. Absent, every member takes `radius`.
   */
  readonly memberRadius?: (key: string, member: number) => number;
  /** The largest member footprint radius, which bounds every group's reach. */
  readonly radius: number;
  /** Distance between neighbouring members on the group's line, widened to two hulls plus the gap. */
  readonly spacing: number;
  /**
   * Smallest member count a group may shrink to so it fits the local admission budget. Absent, a
   * group keeps its drawn size.
   */
  readonly smallest?: number;
  /**
   * Anchors per group before it is dropped. Without a lattice, later anchors spread out to
   * `search` over the tries.
   */
  readonly tries: number;
}

/** Distance between neighbours on the line, widened to clear both hulls. */
function memberStep(gap: number, spacing: number, a: number, b: number): number {
  return Math.max(spacing, a + b + gap);
}

/** Ring radius that clears the whole group's extent and every neighbouring escort. */
function escortRing(gap: number, extent: number, escort: EscortTarget, count: number): number {
  const neighbours = count > 1 ? (2 * escort.radius + gap) / (2 * Math.sin(Math.PI / count)) : 0;
  return Math.max(escort.ring, extent + escort.radius + gap, neighbours);
}

/** Upper bound on every group's footprint, over all its member sizes and escort options. */
export function formationReach(gap: number, targets: readonly EnemyTarget[]): number {
  let reach = 0;
  for (const target of targets) {
    const step = memberStep(gap, target.spacing, target.radius, target.radius);
    const extent = ((target.groupSize[1] - 1) / 2) * step + target.radius;
    reach = Math.max(reach, extent);
    for (const escort of target.escorts ?? []) {
      reach = Math.max(reach, escortRing(gap, extent, escort, escort.groupSize[1]) + escort.radius);
    }
  }
  return reach;
}

/** A line of members and a single escort ring centred on the same anchor. */
export function groupFormation(
  gap: number,
  chunkKey: string,
  memberKey: string,
  group: string,
  target: EnemyTarget,
  escort: EscortTarget | undefined,
  stations: number,
  members: number,
  anchor: Vec,
  phase: number,
) {
  const radii = Array.from(
    { length: members },
    (_, member) => target.memberRadius?.(memberKey, member) ?? target.radius,
  );
  const steps = radii
    .slice(1)
    .map((radius, index) => memberStep(gap, target.spacing, radii[index]!, radius));
  let offset = -steps.reduce((sum, step) => sum + step, 0) / 2;
  const leaders = radii.map((radius, member) => {
    const leader = {
      archetype: target.kind,
      category: "enemy" as const,
      chunk: chunkKey,
      group,
      id: `${group}:${member}`,
      kind: target.kind,
      radius,
      x: anchor.x + offset,
      y: anchor.y,
    };
    offset += steps[member] ?? 0;
    return leader;
  });
  if (!escort) {
    return leaders;
  }
  const extent = Math.max(...leaders.map(({ radius, x }) => Math.abs(x - anchor.x) + radius));
  const ring = escortRing(gap, extent, escort, stations);
  const escorts = Array.from({ length: stations }, (_, station) => {
    const angle = 2 * Math.PI * (phase + station / stations);
    const x = anchor.x + Math.cos(angle) * ring;
    const leader = leaders.reduce((closest, member) =>
      Math.abs(x - member.x) < Math.abs(x - closest.x) ? member : closest,
    );
    return {
      archetype: escort.archetype,
      category: "enemy" as const,
      chunk: chunkKey,
      group,
      id: `${group}:escort:${station}`,
      kind: escort.kind,
      leader: leader.id,
      radius: escort.radius,
      x,
      y: anchor.y + Math.sin(angle) * ring,
    };
  });
  return [...leaders, ...escorts];
}
