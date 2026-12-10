import type { Vec } from "../../../data/types.ts";

/** Escorts stationed on a ring around each leader of an enemy group. */
export interface EscortTarget {
  /** The escorts' archetype, for the local admission limits. */
  readonly archetype: string;
  readonly kind: string;
  readonly perLeader: number;
  readonly radius: number;
  /**
   * Distance from the leader's centre to each escort's, widened so each escort keeps the gap from
   * its leader and its neighbours on the ring.
   */
  readonly ring: number;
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
  readonly escorts?: EscortTarget;
  /**
   * Neighbouring members sit far enough apart that each one's escort ring keeps the gap from the
   * other and its escort ring. Absent, members keep the line spacing.
   */
  readonly escortsClear?: boolean;
  readonly gather?: GatherTarget;
  /** Inclusive member count range of one group. */
  readonly groupSize: readonly [number, number];
  /** The archetype, which also names the target. */
  readonly kind: string;
  /**
   * A member's footprint radius by the chunk key its group is planned in and its index on the
   * line, at most `radius`. Absent, every member takes `radius`.
   */
  readonly memberRadius?: (chunk: string, member: number) => number;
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

/** Line spacing between neighbouring members: their spacing, or wider for hulls plus the gap. */
function lineSpacing(gap: number, target: EnemyTarget): number {
  return memberStep(gap, target, target.radius, target.radius);
}

/**
 * Distance between neighbouring members of footprints `a` and `b`: the target's spacing, or
 * wider for both hulls plus the gap, or, where escorts keep clear, for both escort rings plus the
 * gap.
 */
function memberStep(gap: number, target: EnemyTarget, a: number, b: number): number {
  const escort = target.escorts;
  const rings =
    target.escortsClear && escort
      ? escortRing(gap, a, escort) + escortRing(gap, b, escort) + 2 * escort.radius + gap
      : 0;
  return Math.max(target.spacing, a + b + gap, rings);
}

/**
 * Escort ring radius: the escort ring, or wider so each escort keeps the gap from its leader and
 * from its neighbours on the ring.
 */
function escortRing(gap: number, leader: number, escort: EscortTarget): number {
  const neighbours =
    escort.perLeader > 1
      ? (2 * escort.radius + gap) / (2 * Math.sin(Math.PI / escort.perLeader))
      : 0;
  return Math.max(escort.ring, leader + escort.radius + gap, neighbours);
}

/**
 * The farthest any group's member or escort footprint can reach from its anchor, over the
 * supplied enemy targets at their largest size.
 */
export function formationReach(gap: number, targets: readonly EnemyTarget[]): number {
  let reach = 0;
  for (const target of targets) {
    const line = ((target.groupSize[1] - 1) / 2) * lineSpacing(gap, target);
    const escort = target.escorts;
    reach = Math.max(
      reach,
      line + target.radius,
      escort ? line + escortRing(gap, target.radius, escort) + escort.radius : 0,
    );
  }
  return reach;
}

/**
 * A whole group at an anchor: members on a line centred on it, each pair of neighbours their
 * spacing or two footprints plus the gap apart, and each leader's escorts evenly on its
 * `escortRing` from `phase`.
 */
export function groupFormation(
  gap: number,
  chunkKey: string,
  group: string,
  target: EnemyTarget,
  members: number,
  anchor: Vec,
  phase: number,
) {
  const formation = [];
  const radii = Array.from(
    { length: members },
    (_, member) => target.memberRadius?.(chunkKey, member) ?? target.radius,
  );
  const steps = radii
    .slice(1)
    .map((radius, index) => memberStep(gap, target, radii[index]!, radius));
  let offset = -steps.reduce((sum, step) => sum + step, 0) / 2;
  for (let member = 0; member < members; member++) {
    const radius = radii[member]!;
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
    formation.push(leader);
    const escort = target.escorts;
    if (!escort) {
      continue;
    }
    const ring = escortRing(gap, radius, escort);
    const stations = escort.perLeader;
    for (let station = 0; station < stations; station++) {
      const angle = 2 * Math.PI * (phase + station / stations);
      formation.push({
        archetype: escort.archetype,
        category: "enemy" as const,
        chunk: chunkKey,
        group,
        id: `${group}:${member}:escort:${station}`,
        kind: escort.kind,
        leader: leader.id,
        radius: escort.radius,
        x: leader.x + Math.cos(angle) * ring,
        y: leader.y + Math.sin(angle) * ring,
      });
    }
  }
  return formation;
}
