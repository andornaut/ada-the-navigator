import { chanceRound, randomInt, randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import type { Vec } from "../data/types.ts";
import {
  clumpDepth,
  type EnemyTarget,
  type ExclusionZone,
  planRegion,
  ROCK_ARRANGEMENTS,
  rocksPerChoice,
  SPAWN_RULE,
  type SpawnBand,
  spawnBandAt,
  type SpawnCategory,
  SpawnMemo,
  type SpawnPlacement,
  type SpawnPlan,
  type SpawnRegion,
  type SpawnRules,
  type SpawnSeeds,
  warmRegion,
} from "./spawn/planner/index.ts";
import { periodicWorldGrid, worldCellKey } from "./world/index.ts";

const CLUSTER = { radius: 300, share: 0.5, size: [1, 3] } as const;
/** Tries per spawn for every fixture target. */
const TRIES = 12;
const band: SpawnBand = {
  enemies: [
    {
      density: 1,
      escorts: [
        { archetype: "escort", groupSize: [1, 3], kind: "escort", radius: 8, ring: 70, weight: 1 },
      ],
      groupSize: [1, 2],
      kind: "heavy",
      radius: 40,
      spacing: 120,
      tries: TRIES,
    },
    {
      density: 0.7,
      groupSize: [2, 4],
      kind: "fighter",
      radius: 10,
      spacing: 100,
      tries: TRIES,
    },
  ],
  from: 0,
  moving: [
    {
      cluster: CLUSTER,
      density: 1.5,
      from: ["big", "small"],
      kind: "mover",
      speed: { large: [10, 80], small: [10, 80] },
    },
  ],
  rocks: [
    {
      density: 0.6,
      kind: "big",
      shapes: [{ id: "big-a", radius: 70, size: "large", weight: 1 }],
      tries: TRIES,
    },
    {
      density: 6,
      kind: "small",
      shapes: [
        { id: "small-a", radius: 15, size: "small", weight: 2 },
        { id: "small-b", radius: 30, size: "small", weight: 1 },
      ],
      tries: TRIES,
    },
  ],
};
const rules: SpawnRules = {
  bands: [band],
  chunkSize: 512,
  corridor: 20,
  gap: 40,
  order: ["enemies", "rocks", "moving"],
  search: 256,
};
const region: SpawnRegion = { cell: { x: -1, y: -1 }, columns: 3, exclusions: [], rows: 3 };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const MOVING_SEEDS = Array.from({ length: 24 }, (_, index) => index + 1);

/** One number as both the world and the encounter seed. */
function seeds(seed: number): SpawnSeeds {
  return { encounter: seed, world: seed };
}

/** Movers by shared velocity: each cluster, and each solo rock alone. */
function clustersOf(movers: readonly SpawnPlacement[]): SpawnPlacement[][] {
  const clusters = new Map<string, SpawnPlacement[]>();
  for (const mover of movers) {
    const key = `${mover.chunk}:${JSON.stringify(mover.moving!.velocity)}`;
    clusters.set(key, [...(clusters.get(key) ?? []), mover]);
  }
  return [...clusters.values()];
}

function pairs(placements: readonly SpawnPlacement[]): [SpawnPlacement, SpawnPlacement][] {
  return placements.flatMap((a, index) =>
    placements.slice(index + 1).map((b) => [a, b] as [SpawnPlacement, SpawnPlacement]),
  );
}

/** Placed rocks of a kind, or whole groups of an enemy kind. */
function deliveredOf(plan: SpawnPlan, kind: string): number {
  return plan.report.kinds[kind]!.unit === "groups"
    ? new Set(
        plan.placements
          .filter((placement) => placement.kind === kind && !placement.leader)
          .map((placement) => placement.group),
      ).size
    : plan.placements.filter(
        (placement) => placement.kind === kind || placement.moving?.kind === kind,
      ).length;
}

describe("planRegion", () => {
  it("returns the same plan for the same seed, rules and region", () => {
    for (const seed of SEEDS) {
      expect(planRegion(rules, seeds(seed), region)).toEqual(
        planRegion(rules, seeds(seed), region),
      );
    }
    expect(planRegion(rules, seeds(1), region).placements).not.toEqual(
      planRegion(rules, seeds(2), region).placements,
    );
  });

  it("admits oversized Huge only inside the chunk's outside lanes, clear of protected sites", () => {
    const huge = { id: "huge", radius: 140, size: "huge", weight: 1 } as const;
    const square = {
      ...rules,
      bands: [
        {
          enemies: [],
          from: 0,
          moving: [],
          rocks: [
            { density: 1, kind: "huge", packing: { compactFrom: 1 }, shapes: [huge], tries: 48 },
          ],
        },
      ],
      worldSide: 4096,
    };
    const cell = { x: 3, y: 0 };
    const area = { cell, columns: 1, exclusions: [], rows: 1 };
    const plan = planRegion(square, seeds(1), area);
    const rock = plan.placements[0]!;
    expect(rock.shape).toBe("huge");
    const margin = huge.radius + rules.corridor!;
    expect(rock.x - cell.x * rules.chunkSize).toBeGreaterThanOrEqual(margin);
    expect(rock.x - cell.x * rules.chunkSize).toBeLessThanOrEqual(rules.chunkSize - margin);
    expect(rock.y).toBeGreaterThanOrEqual(margin);
    expect(rock.y).toBeLessThanOrEqual(rules.chunkSize - margin);
    const alias = planRegion(square, seeds(1), { ...area, cell: { x: -5, y: 0 } });
    expect(alias.placements[0]!.id).toBe(rock.id);
    expect(alias.placements[0]!.x + square.worldSide).toBeCloseTo(rock.x, 10);
    expect(alias.placements[0]!.y).toBe(rock.y);
    const protectedArea = planRegion(square, seeds(1), {
      ...area,
      exclusions: [
        {
          applies: ["rock"],
          rule: "protected",
          shape: {
            kind: "disc",
            radius: 200,
            x: (cell.x + 0.5) * rules.chunkSize - square.worldSide,
            y: rules.chunkSize / 2,
          },
        },
      ],
    });
    expect(protectedArea.placements).toEqual([]);
    expect(protectedArea.report.kinds.huge?.drops.protected).toBe(1);
  });

  it("maps a cluster's shared speed fraction across each size's range and leaves paths unchecked", () => {
    const mixed = {
      ...rules,
      bands: [
        {
          enemies: [],
          from: 0,
          moving: [
            {
              cluster: { radius: 2000, share: 1, size: [1, 1] as const },
              density: 2,
              from: ["small", "large"],
              fromPlaced: { kinds: ["small"] },
              kind: "mover",
              speed: { large: [30, 90] as const, small: [50, 150] as const },
            },
          ],
          rocks: [
            {
              density: 1,
              kind: "small",
              shapes: [{ id: "small", radius: 15, size: "small" as const, weight: 1 }],
              tries: 48,
            },
            {
              density: 1,
              kind: "large",
              shapes: [{ id: "large", radius: 70, size: "large" as const, weight: 1 }],
              tries: 48,
            },
          ],
        },
      ],
    };
    const area = { cell: { x: 0, y: 0 }, columns: 1, exclusions: [], rows: 1 };
    const plan = planRegion(mixed, seeds(17), area);
    const large = plan.placements.find(({ kind }) => kind === "large")!;
    const small = plan.placements.find(({ kind }) => kind === "small")!;
    expect(large.moving?.clustered).toBe(true);
    expect(small.moving?.clustered).toBe(true);
    const fast = small.moving!.velocity;
    const slow = large.moving!.velocity;
    const fraction = (Math.hypot(fast.x, fast.y) - 50) / 100;
    expect(fraction).toBeGreaterThan(0);
    expect(fraction).toBeLessThan(1);
    expect(Math.hypot(slow.x, slow.y)).toBeCloseTo(30 + 60 * fraction);
    // Both ranges are 3 / 5 apart, so the shared fraction and heading keep that ratio.
    expect(slow.x).toBeCloseTo((fast.x * 3) / 5);
    expect(slow.y).toBeCloseTo((fast.y * 3) / 5);

    // A moving-rock zone across either rock's path, clear of its start, changes nothing.
    for (const [rock, velocity] of [
      [small, fast],
      [large, slow],
    ] as const) {
      const crossed = planRegion(mixed, seeds(17), {
        ...area,
        exclusions: [
          {
            applies: ["moving"],
            rule: "protected",
            shape: {
              kind: "disc",
              radius: 10,
              x: rock.x + velocity.x * 24,
              y: rock.y + velocity.y * 24,
            },
          },
        ],
      });
      expect(crossed.placements).toEqual(plan.placements);
      expect(crossed.report.kinds.mover).toEqual(plan.report.kinds.mover);
    }
  });

  it("draws rocks from the world seed and enemy groups from the encounter seed", () => {
    const rocksOnly = { ...rules, bands: [{ ...band, enemies: [] }] };
    const of = (plan: SpawnPlan, category: SpawnPlacement["category"]) =>
      plan.placements.filter((placement) => placement.category === category);
    for (const seed of SEEDS) {
      const world = { encounter: seed, world: seed + 100 };
      expect(of(planRegion(rules, world, region), "enemy")).toEqual(
        of(planRegion(rules, seeds(seed), region), "enemy"),
      );
      expect(planRegion(rocksOnly, { encounter: seed + 100, world: seed }, region)).toEqual(
        planRegion(rocksOnly, seeds(seed), region),
      );
    }
  });

  it("keeps every footprint plus the gap clear of every other", () => {
    for (const seed of SEEDS) {
      const { placements } = planRegion(rules, seeds(seed), region);
      expect(placements.length).toBeGreaterThan(40);
      for (const [a, b] of pairs(placements)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
          // Formation spacings land on exactly two radii plus the gap, up to rounding.
          a.radius + b.radius + rules.gap - 1e-9,
        );
      }
    }
  });

  it("keeps static rocks out of the chunk lanes", () => {
    const size = rules.chunkSize;
    const lane = rules.corridor!;
    for (const seed of SEEDS) {
      for (const rock of planRegion(rules, seeds(seed), region).placements) {
        if (rock.category !== "rock") {
          continue;
        }
        const local = (value: number) => ((value % (size / 2)) + size / 2) % (size / 2);
        for (const offset of [local(rock.x), local(rock.y)]) {
          expect(offset).toBeGreaterThanOrEqual(rock.radius + lane);
          expect(size / 2 - offset).toBeGreaterThanOrEqual(rock.radius + lane);
        }
      }
    }
  });

  it("keeps out only a path zone's band, not the rest of its bounding box", () => {
    // An L along the region's left and bottom edges: its box spans the whole region.
    const corner: ExclusionZone = {
      applies: ["rock"],
      rule: "current",
      shape: {
        halfWidth: 40,
        kind: "path",
        points: [
          { x: -512, y: 1024 },
          { x: -512, y: -512 },
          { x: 1024, y: -512 },
        ],
      },
    };
    const rocks = { ...rules, bands: [{ ...band, enemies: [], moving: [] }] };
    for (const seed of SEEDS) {
      const placements = planRegion(rocks, seeds(seed), {
        ...region,
        exclusions: [corner],
      }).placements;
      expect(placements.length).toBeGreaterThan(0);
      for (const rock of placements) {
        const gap = Math.min(rock.x + 512, rock.y + 512) - 40;
        expect(gap).toBeGreaterThanOrEqual(rock.radius);
      }
    }
  });

  it("keeps each category out of the zones that apply to it", () => {
    const exclusions: ExclusionZone[] = [
      {
        applies: ["rock", "enemy"],
        rule: "calm",
        shape: { kind: "disc", radius: 300, x: 0, y: 0 },
      },
      { applies: ["enemy"], rule: "arrival", shape: { kind: "disc", radius: 200, x: 500, y: 500 } },
      {
        applies: ["rock", "moving"],
        rule: "current",
        shape: {
          halfWidth: 60,
          kind: "path",
          points: [
            { x: -768, y: 600 },
            { x: 0, y: 400 },
            { x: 768, y: 600 },
          ],
        },
      },
      {
        applies: ["moving"],
        rule: "channel",
        shape: { kind: "disc", radius: 250, x: -500, y: -500 },
      },
    ];
    const zoned = { ...region, exclusions };
    let rocksInEnemyZone = 0;
    for (const seed of SEEDS) {
      const plan = planRegion(rules, seeds(seed), zoned);
      for (const placement of plan.placements) {
        const categories: SpawnCategory[] = [
          placement.category,
          ...(placement.moving ? ["moving" as const] : []),
        ];
        for (const zone of exclusions) {
          if (!zone.applies.some((category) => categories.includes(category))) {
            continue;
          }
          if (zone.shape.kind === "disc") {
            expect(
              Math.hypot(placement.x - zone.shape.x, placement.y - zone.shape.y),
            ).toBeGreaterThanOrEqual(zone.shape.radius + placement.radius);
          } else {
            // The test path's segments are sampled densely enough to bound its distance.
            const points = zone.shape.points;
            for (let index = 1; index < points.length; index++) {
              const [a, b] = [points[index - 1]!, points[index]!];
              for (let step = 0; step <= 200; step++) {
                const t = step / 200;
                const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
                expect(Math.hypot(placement.x - at.x, placement.y - at.y)).toBeGreaterThanOrEqual(
                  zone.shape.halfWidth + placement.radius - 1e-6,
                );
              }
            }
          }
        }
        if (
          placement.category === "rock" &&
          Math.hypot(placement.x - 500, placement.y - 500) < 200 + placement.radius
        ) {
          rocksInEnemyZone++;
        }
      }
      for (const rule of ["calm", "current"]) {
        expect(
          Object.values(plan.report.kinds).some((kind) => (kind.rejections[rule] ?? 0) > 0),
        ).toBe(true);
      }
    }
    // A zone for enemies alone still admits rocks.
    expect(rocksInEnemyZone).toBeGreaterThan(0);
  });

  it("chooses moving rocks from the placed rocks without changing them", () => {
    const still = { ...rules, bands: [{ ...band, enemies: [], moving: [] }] };
    let moved = 0;
    for (const seed of SEEDS) {
      const plan = planRegion({ ...rules, bands: [{ ...band, enemies: [] }] }, seeds(seed), region);
      const base = planRegion(still, seeds(seed), region);
      const at = (placement: SpawnPlacement) => [placement.id, placement.x, placement.y];
      expect(plan.placements.map(at)).toEqual(base.placements.map(at));
      expect(base.placements.some((placement) => placement.moving)).toBe(false);
      const movers = plan.placements.filter((placement) => placement.moving);
      moved += movers.length;
      for (const mover of movers) {
        expect(["big", "small"]).toContain(mover.kind);
        const speed = Math.hypot(mover.moving!.velocity.x, mover.moving!.velocity.y);
        expect(speed).toBeGreaterThanOrEqual(10);
        expect(speed).toBeLessThanOrEqual(80);
      }
      for (const cluster of clustersOf(movers)) {
        // A cluster shares one velocity and holds a leader and 1 to 3 pulled rocks.
        expect(cluster.length).toBeLessThanOrEqual(4);
        expect(cluster.every((mover) => mover.moving!.clustered)).toBe(cluster.length > 1);
      }
    }
    expect(moved).toBeGreaterThan(40);
  });

  it("pulls each cluster from its leader's nearest free rocks within the cluster radius", () => {
    let clusters = 0;
    for (const seed of MOVING_SEEDS) {
      const plan = planRegion({ ...rules, bands: [{ ...band, enemies: [] }] }, seeds(seed), region);
      const still = plan.placements.filter((placement) => !placement.moving);
      for (const cluster of clustersOf(plan.placements.filter((placement) => placement.moving))) {
        if (cluster.length < 2) {
          continue;
        }
        clusters++;
        const apart = (a: SpawnPlacement, b: SpawnPlacement) => Math.hypot(a.x - b.x, a.y - b.y);
        // Some member, the leader, has every other within the radius, and every still rock of
        // its chunk is no nearer to it than the farthest rock it pulled.
        expect(
          cluster.some((leader) => {
            const reach = Math.max(...cluster.map((rock) => apart(leader, rock)));
            return (
              reach <= CLUSTER.radius &&
              still
                .filter((rock) => rock.chunk === leader.chunk)
                .every((rock) => apart(leader, rock) >= reach)
            );
          }),
          cluster[0]!.id,
        ).toBe(true);
      }
    }
    expect(clusters).toBeGreaterThan(30);
  });

  it("leads clusters with a seeded share of chosen rocks and counts every mover", () => {
    const target = band.moving[0]!;
    expect(rocksPerChoice(target, [])).toBe(2);
    // Two rocks 100 apart can pull one each, and a lone rock none: a mean pull of 2 / 3.
    const rocks = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 1000, y: 0 },
    ];
    expect(rocksPerChoice(target, rocks)).toBeCloseTo(1 + 0.5 * (2 / 3));
    expect(rocksPerChoice({ ...target, cluster: { ...CLUSTER, radius: 50 } }, rocks)).toBe(1);
    expect(
      rocksPerChoice(
        { density: 1, from: ["big"], kind: "solo", speed: { large: [10, 80] } },
        rocks,
      ),
    ).toBe(1);
    let chunks = 0;
    let moved = 0;
    let leaders = 0;
    let solos = 0;
    for (const seed of MOVING_SEEDS) {
      const plan = planRegion({ ...rules, bands: [{ ...band, enemies: [] }] }, seeds(seed), region);
      const movers = plan.placements.filter((placement) => placement.moving);
      const report = plan.report.kinds.mover!;
      expect(report.delivered).toBe(movers.length);
      expect(report.requested).toBe(report.delivered + report.dropped);
      chunks += region.columns * region.rows;
      moved += movers.length;
      for (const cluster of clustersOf(movers)) {
        if (cluster.length > 1) {
          leaders++;
        } else {
          solos++;
        }
      }
    }
    // Half the chosen rocks lead, and pulled rocks count, so movers match the density.
    expect(leaders / (leaders + solos)).toBeGreaterThan(0.4);
    expect(leaders / (leaders + solos)).toBeLessThan(0.6);
    expect(moved / chunks).toBeGreaterThan(0.8 * band.moving[0]!.density);
    expect(moved / chunks).toBeLessThan(1.2 * band.moving[0]!.density);
  });

  it("accounts for every request as delivered or dropped, by rule", () => {
    const crowded: SpawnRules = {
      ...rules,
      bands: [
        { ...band, rocks: band.rocks.map((rock) => ({ ...rock, density: rock.density * 3 })) },
      ],
    };
    let dropped = 0;
    for (const seed of SEEDS) {
      const plan = planRegion(crowded, seeds(seed), region);
      for (const [kind, report] of Object.entries(plan.report.kinds)) {
        expect(report.requested).toBe(report.delivered + report.dropped);
        expect(report.dropped).toBe(Object.values(report.drops).reduce((sum, n) => sum + n, 0));
        expect(report.delivered).toBe(deliveredOf(plan, kind));
        dropped += report.dropped;
      }
    }
    expect(dropped).toBeGreaterThan(0);
  });

  it("drops a rock or a whole group after its tries", () => {
    const everywhere: ExclusionZone = {
      applies: ["rock", "enemy"],
      rule: "closed",
      shape: { kind: "disc", radius: 5000, x: 0, y: 0 },
    };
    const plan = planRegion(rules, seeds(3), { ...region, exclusions: [everywhere] });
    expect(plan.placements).toEqual([]);
    for (const kind of ["big", "small", "heavy", "fighter"]) {
      const report = plan.report.kinds[kind]!;
      expect(report.requested).toBeGreaterThan(0);
      expect(report.drops).toEqual({ closed: report.requested });
      expect(report.rejections.closed).toBe(report.requested * TRIES);
    }
    expect(plan.report.kinds.heavy!.unit).toBe("groups");
    expect(plan.report.kinds.small!.unit).toBe("rocks");
    // Escorts belong to their group and are not counted on their own.
    expect(plan.report.kinds.escort).toBeUndefined();
    expect(plan.report.kinds.mover!.drops).toEqual({
      [SPAWN_RULE.noSourceRock]: plan.report.kinds.mover!.requested,
    });
  });

  it("places every member and escort of a group or none of it", () => {
    let groups = 0;
    for (const seed of SEEDS) {
      const plan = planRegion(rules, seeds(seed), region);
      for (const target of band.enemies) {
        const members = plan.placements.filter(
          (placement) => placement.kind === target.kind && !placement.leader,
        );
        for (const group of new Set(members.map((member) => member.group))) {
          groups++;
          const own = members.filter((member) => member.group === group);
          expect(own.map((member) => member.id).sort()).toEqual(
            own.map((_, index) => `${group}:${index}`).sort(),
          );
          expect(own.length).toBeGreaterThanOrEqual(target.groupSize[0]);
          expect(own.length).toBeLessThanOrEqual(target.groupSize[1]);
          // Members keep their formation line exactly.
          for (const member of own) {
            expect(member.y).toBe(own[0]!.y);
          }
          const escorts = plan.placements.filter(
            (placement) => placement.group === group && placement.leader,
          );
          const [least, most] = target.escorts?.[0]?.groupSize ?? [0, 0];
          expect(escorts.length).toBeGreaterThanOrEqual(least);
          expect(escorts.length).toBeLessThanOrEqual(most);
          for (const escort of escorts) {
            expect(own.some(({ id }) => id === escort.leader)).toBe(true);
          }
        }
        const report = plan.report.kinds[target.kind]!;
        expect(report.delivered).toBe(new Set(members.map((member) => member.group)).size);
      }
    }
    expect(groups).toBeGreaterThan(40);
  });

  describe("spaces member hulls and their escort ring by the gap", () => {
    const pair = (target: EnemyTarget) =>
      planRegion(
        { ...rules, bands: [{ ...band, enemies: [target], moving: [], rocks: [] }], gap: 20 },
        seeds(1),
        { ...region, columns: 1, rows: 1 },
      );
    const leaders = (plan: SpawnPlan) =>
      plan.placements.filter((placement) => placement.category === "enemy" && !placement.leader);

    it("centres one ring around both frigates and clears both hulls", () => {
      const plan = pair({
        density: 1,
        escorts: [
          {
            archetype: "escort",
            groupSize: [2, 2],
            kind: "escort",
            radius: 10,
            ring: 110,
            weight: 1,
          },
        ],
        groupSize: [2, 2],
        kind: "frigate",
        radius: 50,
        spacing: 100,
        tries: TRIES,
      });
      expect(plan.report.kinds.frigate).toMatchObject({ delivered: 1, requested: 1 });
      const [a, b] = leaders(plan);
      expect(Math.abs(a!.x - b!.x)).toBeCloseTo(120);
      const escorts = plan.placements.filter((placement) => placement.leader);
      expect(escorts).toHaveLength(2);
      for (const escort of escorts) {
        for (const hull of [a!, b!]) {
          expect(Math.hypot(escort.x - hull.x, escort.y - hull.y)).toBeGreaterThanOrEqual(80);
        }
        // Half the member spacing, the frigate's radius, the escort's radius and the gap.
        expect(Math.hypot(escort.x - (a!.x + b!.x) / 2, escort.y - a!.y)).toBeCloseTo(140);
      }
    });

    it("keeps the member spacing for hulls it already clears", () => {
      const plan = pair({
        density: 1,
        groupSize: [3, 3],
        kind: "fighter",
        radius: 10,
        spacing: 100,
        tries: TRIES,
      });
      const xs = leaders(plan)
        .map((member) => member.x)
        .sort((p, q) => p - q);
      expect(xs).toHaveLength(3);
      expect(xs[1]! - xs[0]!).toBeCloseTo(100);
      expect(xs[2]! - xs[1]!).toBeCloseTo(100);
    });

    it("widens an escort ring so escorts clear each other", () => {
      const plan = pair({
        density: 1,
        escorts: [
          {
            archetype: "escort",
            groupSize: [6, 6],
            kind: "escort",
            radius: 10,
            ring: 30,
            weight: 1,
          },
        ],
        groupSize: [1, 1],
        kind: "capital",
        radius: 10,
        spacing: 100,
        tries: TRIES,
      });
      const escorts = plan.placements.filter((placement) => placement.leader);
      expect(escorts).toHaveLength(6);
      // Six escorts of radius 10 need a chord of 40, so a ring of 40 / (2 sin 30 degrees) = 40.
      for (const [index, escort] of escorts.entries()) {
        const next = escorts[(index + 1) % escorts.length]!;
        expect(Math.hypot(escort.x - next.x, escort.y - next.y)).toBeCloseTo(40);
      }
    });
  });

  it("tries further anchors before dropping a group", () => {
    const blocks: ExclusionZone[] = [-1, 0, 1].flatMap((x) =>
      [-1, 0, 1].map((y) => ({
        applies: ["enemy" as const],
        rule: "block",
        shape: { kind: "disc" as const, radius: 180, x: x * 512 + 256, y: y * 512 + 256 },
      })),
    );
    const enemies = { ...rules, bands: [{ ...band, moving: [], rocks: [] }] };
    let retried = 0;
    for (const seed of SEEDS) {
      const report = planRegion(enemies, seeds(seed), { ...region, exclusions: blocks }).report
        .kinds.heavy!;
      const drops = report.drops.block ?? 0;
      // Rejected anchors beyond those of dropped groups belong to groups placed on a later try.
      retried += (report.rejections.block ?? 0) - drops * TRIES;
      expect(report.delivered + report.dropped).toBe(report.requested);
    }
    expect(retried).toBeGreaterThan(0);
  });

  it("plans passes in the rules' order, so earlier passes claim space first", () => {
    const without = (omit: "enemies" | "rocks") => ({
      ...rules,
      bands: [{ ...band, moving: [], [omit]: [] }],
    });
    const ofCategory = (plan: SpawnPlan, category: "enemy" | "rock") =>
      plan.placements.filter((placement) => placement.category === category);
    const rocksFirst = { ...rules, order: ["rocks", "moving", "enemies"] as const };
    let shortfall = 0;
    for (const seed of SEEDS) {
      const enemiesFirst = planRegion(rules, seeds(seed), region);
      expect(ofCategory(enemiesFirst, "enemy")).toEqual(
        ofCategory(planRegion(without("rocks"), seeds(seed), region), "enemy"),
      );
      const rocks = planRegion(rocksFirst, seeds(seed), region);
      expect(ofCategory(rocks, "rock").map(({ id, x, y }) => [id, x, y])).toEqual(
        ofCategory(
          planRegion({ ...without("enemies"), order: rocksFirst.order }, seeds(seed), region),
          "rock",
        ).map(({ id, x, y }) => [id, x, y]),
      );
      shortfall += rocks.report.kinds.small!.delivered - enemiesFirst.report.kinds.small!.delivered;
    }
    // Static rocks placed after the enemy groups lose room to them.
    expect(shortfall).toBeGreaterThan(0);
  });

  describe("blends target densities across band boundaries", () => {
    const lower: SpawnBand = {
      enemies: [],
      from: 0,
      moving: [],
      rocks: [{ ...band.rocks[0]!, density: 1 }],
    };
    const upper: SpawnBand = {
      enemies: [],
      from: 1000,
      moving: [],
      rocks: [
        { ...band.rocks[0]!, density: 3 },
        { ...band.rocks[1]!, density: 2 },
      ],
    };
    const blended = { ...rules, bands: [lower, upper], blend: 400 };
    const densities = (distance: number) =>
      Object.fromEntries(
        spawnBandAt(blended, { x: distance, y: 0 }).rocks.map((rock) => [rock.kind, rock.density]),
      );

    it("switches outside the blend width and mixes linearly inside it", () => {
      expect(densities(700)).toEqual({ big: 1 });
      expect(densities(800)).toEqual({ big: 1 });
      expect(densities(900)).toEqual({ big: 1.5, small: 0.5 });
      expect(densities(1000)).toEqual({ big: 2, small: 1 });
      expect(densities(1100)).toEqual({ big: 2.5, small: 1.5 });
      expect(densities(1200)).toEqual({ big: 3, small: 2 });
    });

    it("keeps other values from the active band", () => {
      const admission = { archetypes: 1, cap: 3 };
      const banded = { ...blended, bands: [lower, { ...upper, admission }] };
      expect(spawnBandAt(banded, { x: 950, y: 0 }).admission).toBeUndefined();
      expect(spawnBandAt(banded, { x: 1050, y: 0 }).admission).toEqual(admission);
    });
  });

  describe("admits groups within the local budget", () => {
    const single = { ...region, columns: 1, rows: 1 };
    const admitting = (
      enemies: readonly EnemyTarget[],
      admission: { archetypes: number; cap: number },
      allowance = 2,
    ): SpawnPlan =>
      planRegion(
        {
          ...rules,
          admission: { allowance, capital: "capital", maxCapitals: 1 },
          bands: [{ admission, enemies, from: 0, moving: [], rocks: [] }],
          gap: 20,
        },
        seeds(1),
        single,
      );
    const fighters = (smallest?: number): EnemyTarget => ({
      density: 4,
      groupSize: [3, 3],
      kind: "fighter",
      radius: 10,
      spacing: 100,
      tries: TRIES,
      ...(smallest === undefined ? {} : { smallest }),
    });

    it("admits each group on its own members, whatever groups lie nearby", () => {
      // Four groups of three in one chunk each fit a budget of three.
      const plan = admitting([fighters()], { archetypes: 1, cap: 3 });
      expect(plan.report.kinds.fighter).toMatchObject({ delivered: 4, requested: 4 });
      expect(plan.placements).toHaveLength(12);
    });

    it("drops a group over its own budget", () => {
      const plan = admitting([fighters()], { archetypes: 2, cap: 2 });
      expect(plan.placements).toEqual([]);
      expect(plan.report.kinds.fighter!.drops).toEqual({ [SPAWN_RULE.admission]: 4 });
    });

    it("shrinks a group over its own budget down to its smallest size", () => {
      const plan = admitting([fighters(1)], { archetypes: 2, cap: 2 });
      expect(plan.report.kinds.fighter).toMatchObject({ delivered: 4, requested: 4 });
      expect(plan.placements).toHaveLength(8);
    });

    const capital: EnemyTarget = {
      density: 2,
      escorts: [
        {
          archetype: "fighter",
          groupSize: [2, 2],
          kind: "capital-escort",
          radius: 10,
          ring: 120,
          weight: 1,
        },
      ],
      groupSize: [1, 1],
      kind: "capital",
      radius: 60,
      spacing: 100,
      tries: TRIES,
    };

    it("adds the allowance for a capital in the group and leaves its escorts uncounted", () => {
      // A capital fits a budget of 0 only with the allowance of 2; its two escorts never count.
      expect(admitting([capital], { archetypes: 2, cap: 0 }).report.kinds.capital).toMatchObject({
        delivered: 2,
        requested: 2,
      });
      expect(
        admitting([capital], { archetypes: 2, cap: 0 }, 0).report.kinds.capital!.drops,
      ).toEqual({ [SPAWN_RULE.admission]: 2 });
      expect(admitting([capital], { archetypes: 2, cap: 1 }, 0).report.kinds.capital).toMatchObject(
        { delivered: 2, requested: 2 },
      );
    });

    it("leaves every heavy's escorts out of the budget and the archetype limit", () => {
      // A frigate fits a budget of one and a single archetype beside its two fighter escorts.
      const frigate = { ...capital, kind: "frigate" };
      expect(admitting([frigate], { archetypes: 1, cap: 1 }, 0).report.kinds.frigate).toMatchObject(
        { delivered: 2, requested: 2 },
      );
      expect(
        admitting([frigate], { archetypes: 1, cap: 0 }, 0).report.kinds.frigate!.drops,
      ).toEqual({ [SPAWN_RULE.admission]: 2 });
    });
  });

  it("gathers a share of groups beside the nearest site in reach", () => {
    const site = { x: 300, y: 260 };
    const target = (share: number): EnemyTarget => ({
      density: 1,
      gather: { distance: 150, reach: 5000, share, site: "ore-field" },
      groupSize: [1, 1],
      kind: "fighter",
      radius: 10,
      spacing: 100,
      tries: TRIES,
    });
    const plan = (share: number) =>
      planRegion(
        {
          ...rules,
          bands: [{ ...band, enemies: [target(share)], moving: [], rocks: [] }],
          gap: 20,
        },
        seeds(1),
        { ...region, sites: { "ore-field": [site, { x: 5000, y: 5000 }] } },
      ).placements;
    const distances = (share: number) =>
      plan(share).map((placement) => Math.hypot(placement.x - site.x, placement.y - site.y));
    // The first anchor beside the site is clear, so each placed group sits on its ring.
    const gathered = distances(1);
    expect(gathered.length).toBeGreaterThan(5);
    expect(gathered.filter((distance) => Math.abs(distance - 150) < 1e-9).length).toBeGreaterThan(
      gathered.length / 2,
    );
    expect(distances(0).filter((distance) => Math.abs(distance - 150) < 1e-9)).toEqual([]);
  });

  it("launches each mover clear of moving-rock zones on one velocity draw, whatever its path meets", () => {
    const zone: ExclusionZone = {
      applies: ["moving"],
      rule: "exclusion",
      shape: { kind: "disc", radius: 300, x: 0, y: 0 },
    };
    const movingOnly = { ...rules, bands: [{ ...band, enemies: [] }] };
    let movers = 0;
    let crossing = 0;
    for (const seed of SEEDS) {
      const plan = planRegion(movingOnly, seeds(seed), { ...region, exclusions: [zone] });
      for (const rock of plan.placements.filter((placement) => placement.moving)) {
        movers++;
        // The starting footprint is clear of the zone.
        expect(Math.hypot(rock.x, rock.y)).toBeGreaterThanOrEqual(300 + rock.radius - 1e-6);
        const { velocity } = rock.moving!;
        let enters = false;
        for (let step = 0; step <= 400 && !enters; step++) {
          const t = (20 * step) / 400;
          enters = Math.hypot(rock.x + velocity.x * t, rock.y + velocity.y * t) < 300 + rock.radius;
        }
        crossing += Number(enters);
      }
      // Only starting footprints inside the zone are rejected; no velocity is.
      const report = plan.report.kinds.mover!;
      expect(Object.keys(report.rejections).filter((rule) => rule !== "exclusion")).toEqual([]);
      expect(Object.keys(report.drops).filter((rule) => rule !== SPAWN_RULE.noSourceRock)).toEqual(
        [],
      );
      expect(report.requested).toBe(report.delivered + report.dropped);
    }
    expect(movers).toBeGreaterThan(20);
    // Some movers head into the zone within 20 seconds.
    expect(crossing).toBeGreaterThan(0);
  });

  it("admits moving paths through ordinary rocks and other movers' paths", () => {
    const pathed = { ...rules, bands: [{ ...band, enemies: [] }] };
    // Earliest time within `seconds` at which two footprints moving at constant velocity touch.
    const touches = (a: SpawnPlacement, b: SpawnPlacement, seconds: number) => {
      const va = a.moving?.velocity ?? { x: 0, y: 0 };
      const vb = b.moving?.velocity ?? { x: 0, y: 0 };
      for (let step = 0; step <= 600; step++) {
        const t = (seconds * step) / 600;
        const gap = Math.hypot(a.x + va.x * t - b.x - vb.x * t, a.y + va.y * t - b.y - vb.y * t);
        if (gap < a.radius + b.radius) {
          return true;
        }
      }
      return false;
    };
    let rockCrossings = 0;
    let moverCrossings = 0;
    for (const seed of SEEDS) {
      const plan = planRegion(pathed, seeds(seed), region);
      const report = plan.report.kinds.mover!;
      // With no protected zone in the region, no mover is rejected or dropped for its path.
      expect(report.rejections).toEqual({});
      expect(Object.keys(report.drops).filter((rule) => rule !== SPAWN_RULE.noSourceRock)).toEqual(
        [],
      );
      const movers = plan.placements.filter((placement) => placement.moving);
      const statics = plan.placements.filter((placement) => !placement.moving);
      for (const [a, b] of pairs(movers)) {
        if (
          JSON.stringify(a.moving!.velocity) !== JSON.stringify(b.moving!.velocity) &&
          touches(a, b, 30)
        ) {
          moverCrossings++;
        }
      }
      for (const mover of movers) {
        rockCrossings += statics.filter((rock) => touches(mover, rock, 30)).length;
      }
    }
    expect(rockCrossings).toBeGreaterThan(0);
    expect(moverCrossings).toBeGreaterThan(0);
  });

  describe("places enemy groups on a seeded lattice", () => {
    const lattice = { cell: 600, occupancy: 0.75, spacing: 200 };
    const solo: EnemyTarget = {
      density: 1,
      groupSize: [1, 1],
      kind: "fighter",
      radius: 10,
      spacing: 100,
      tries: TRIES,
    };
    const latticed = (): SpawnRules => ({
      ...rules,
      bands: [
        { ...band, enemies: [solo, { ...solo, density: 3, kind: "swarm" }], moving: [], rocks: [] },
      ],
      gap: 20,
      lattice,
    });
    const cellOf = (placement: SpawnPlacement) =>
      placement.group!.slice(placement.group!.indexOf(":lattice:") + ":lattice:".length);

    it("keeps one group per cell, inside the cell's inset bounds", () => {
      let groups = 0;
      for (const seed of SEEDS) {
        const plan = planRegion(latticed(), seeds(seed), region);
        const cells = plan.placements.map(cellOf);
        expect(new Set(cells).size).toBe(cells.length);
        for (const placement of plan.placements) {
          const [i, j] = cellOf(placement).split(",").map(Number);
          for (const [value, index] of [
            [placement.x, i!],
            [placement.y, j!],
          ] as const) {
            expect(value).toBeGreaterThanOrEqual(index * 600 + 100);
            expect(value).toBeLessThanOrEqual(index * 600 + 500);
          }
        }
        groups += plan.placements.length;
        const requested = Object.values(plan.report.kinds).reduce(
          (sum, kind) => sum + kind.requested,
          0,
        );
        expect(requested).toBe(plan.placements.length);
      }
      // Up to sixteen cells hold anchors in the 3x3-chunk region; three in four are occupied.
      expect(groups / SEEDS.length).toBeGreaterThan(6);
      expect(groups / SEEDS.length).toBeLessThan(16);
    });

    it("plans a cell's group the same in every region that holds its anchor", () => {
      for (const seed of SEEDS) {
        const a = planRegion(latticed(), seeds(seed), region).placements;
        const b = planRegion(latticed(), seeds(seed), {
          ...region,
          cell: { x: 0, y: 0 },
        }).placements;
        const shared = a.filter((placement) => b.some((other) => other.id === placement.id));
        expect(shared.length).toBeGreaterThan(0);
        for (const placement of shared) {
          expect(b.find((other) => other.id === placement.id)).toEqual(placement);
        }
        // A cell whose anchor lies in both regions is planned in both.
        const inBoth = (placement: SpawnPlacement) =>
          placement.x >= 0 && placement.x < 1024 && placement.y >= 0 && placement.y < 1024;
        expect(
          a
            .filter(inBoth)
            .map((placement) => placement.id)
            .sort(),
        ).toEqual(
          b
            .filter(inBoth)
            .map((placement) => placement.id)
            .sort(),
        );
      }
    });

    it("keeps every two group anchors at least the lattice spacing apart", () => {
      // A zone over part of the region makes blocked groups retry inside their own cells.
      const zone: ExclusionZone = {
        applies: ["enemy"],
        rule: "calm",
        shape: { kind: "disc", radius: 350, x: 300, y: 300 },
      };
      let retried = 0;
      for (const seed of SEEDS) {
        const plan = planRegion(latticed(), seeds(seed), { ...region, exclusions: [zone] });
        for (const [a, b] of pairs(plan.placements)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(200);
        }
        retried += Object.values(plan.report.kinds).reduce(
          (sum, kind) => sum + (kind.rejections.calm ?? 0),
          0,
        );
      }
      expect(retried).toBeGreaterThan(0);
    });
  });

  it("counts only the report's chunks while planning their neighbours", () => {
    const centre = { cell: { x: 0, y: 0 }, columns: 1, rows: 1 };
    for (const seed of SEEDS) {
      const plan = planRegion(rules, seeds(seed), { ...region, report: centre });
      const alone = planRegion(rules, seeds(seed), { ...region, ...centre });
      expect(plan.placements.some((placement) => placement.chunk !== "0,0")).toBe(true);
      for (const kind of ["big", "small", "heavy", "fighter", "mover"]) {
        expect(plan.report.kinds[kind]?.requested ?? 0).toBe(
          alone.report.kinds[kind]?.requested ?? 0,
        );
      }
      expect(plan.report.kinds.small!.delivered).toBe(
        plan.placements.filter(
          (placement) => placement.kind === "small" && placement.chunk === "0,0",
        ).length,
      );
    }
  });

  it("plans only the named passes in the chunks the report leaves out", () => {
    const report = { cell: { x: 0, y: 0 }, columns: 1, neighbours: ["enemies"] as const, rows: 1 };
    for (const seed of SEEDS) {
      const plan = planRegion(rules, seeds(seed), { ...region, report });
      const outside = plan.placements.filter((placement) => placement.chunk !== "0,0");
      expect(outside.length).toBeGreaterThan(0);
      expect(outside.every((placement) => placement.category === "enemy")).toBe(true);
    }
  });

  it("shrinks requests by the share of the chunk that applicable zones cover", () => {
    // A band along x = 128 of half width 128 covers the chunk's left half.
    const half: ExclusionZone = {
      applies: ["rock"],
      rule: "current",
      shape: {
        halfWidth: 128,
        kind: "path",
        points: [
          { x: 128, y: -1000 },
          { x: 128, y: 1500 },
        ],
      },
    };
    const target = (openArea: boolean) =>
      planRegion(
        {
          ...rules,
          bands: [
            {
              ...band,
              enemies: [{ ...band.enemies[1]!, density: 4 }],
              moving: [],
              rocks: [{ ...band.rocks[1]!, density: 8 }],
            },
          ],
          openArea,
        },
        seeds(1),
        { cell: { x: 0, y: 0 }, columns: 1, exclusions: [half], rows: 1 },
      ).report.kinds;
    expect(target(true).small!.requested).toBe(4);
    expect(target(false).small!.requested).toBe(8);
    // The zone applies to rocks alone, so enemy requests keep their full density.
    expect(target(true).fighter!.requested).toBe(4);
  });

  it("drops a rock that cannot fit a quadrant between the lanes", () => {
    const huge = {
      ...rules,
      bands: [
        {
          ...band,
          enemies: [],
          moving: [],
          rocks: [
            {
              density: 2,
              kind: "huge",
              shapes: [{ id: "huge", radius: 120, weight: 1 }],
              tries: TRIES,
            },
          ],
        },
      ],
    };
    const report = planRegion(huge, seeds(1), region).report.kinds.huge!;
    expect(report.delivered).toBe(0);
    expect(report.drops).toEqual({ [SPAWN_RULE.corridor]: report.requested });
  });

  describe("retries other size orders when the largest-first order drops a rock", () => {
    const large = { id: "large", radius: 80, size: "large", weight: 1 } as const;
    const medium = { id: "medium", radius: 50, size: "medium", weight: 2 } as const;
    // Three strata draw exactly one Large and two Medium requests per chunk.
    const sized: SpawnRules = {
      ...rules,
      bands: [
        {
          enemies: [],
          from: 0,
          moving: [],
          rocks: [
            {
              density: 3,
              kind: "rock",
              packing: { compactFrom: 1 },
              shapes: [large, medium],
              tries: 48,
            },
          ],
        },
      ],
    };
    // Discs over three quadrants of chunk 0,0 leave room for one Large or two Medium rocks.
    const disc = (x: number, y: number): ExclusionZone => ({
      applies: ["rock"],
      rule: "protected",
      shape: { kind: "disc", radius: 120, x, y },
    });
    const oneQuadrant = [disc(384, 128), disc(128, 384), disc(384, 384)];
    const chunk = (exclusions: readonly ExclusionZone[]) =>
      planRegion(sized, seeds(1), { cell: { x: 0, y: 0 }, columns: 1, exclusions, rows: 1 });
    /** Exclusions that count each rock position check they are asked about. */
    const counting = (zones: readonly ExclusionZone[]) => {
      const counter = { checks: 0 };
      const counted = zones.map((zone, index) => ({
        ...zone,
        applies: {
          includes: (category: SpawnCategory) => {
            counter.checks += Number(index === 0 && category === "rock");
            return zone.applies.includes(category);
          },
        } as unknown as readonly SpawnCategory[],
      }));
      return { counted, counter };
    };

    it("keeps the order that admits the most rocks", () => {
      const plan = chunk(oneQuadrant);
      expect(plan.report.kinds.rock).toMatchObject({ delivered: 2, dropped: 1, requested: 3 });
      expect(plan.placements.map(({ size }) => size)).toEqual(["medium", "medium"]);
      const [a, b] = plan.placements;
      expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThanOrEqual(
        a!.radius + b!.radius + rules.gap - 1e-9,
      );
    });

    it("keeps the largest-first order when it places every request", () => {
      const plan = chunk([]);
      expect(plan.report.kinds.rock).toMatchObject({ delivered: 3, dropped: 0 });
      expect(plan.placements.map(({ size }) => size)).toEqual(["large", "medium", "medium"]);
    });

    it("plans a chunk the same alone and among neighbours that also retry", () => {
      const alone = chunk(oneQuadrant).placements;
      const exclusions = [-1, 0, 1].flatMap((i) =>
        [-1, 0, 1].flatMap((j) =>
          oneQuadrant.map((zone) => {
            const shape = zone.shape as { kind: "disc"; radius: number; x: number; y: number };
            return { ...zone, shape: { ...shape, x: shape.x + i * 512, y: shape.y + j * 512 } };
          }),
        ),
      );
      const around = { cell: { x: -1, y: -1 }, columns: 3, exclusions, rows: 3 };
      const area = planRegion(sized, seeds(1), around);
      expect(area.report.kinds.rock).toMatchObject({ delivered: 18, dropped: 9 });
      expect(area.placements.filter(({ chunk: key }) => key === alone[0]!.chunk)).toEqual(alone);
      expect(planRegion(sized, seeds(1), around)).toEqual(area);
    });

    it("checks at most each order's tries per request, and retries only after a drop", () => {
      // Off the chunk's corner: near enough to be checked, clear of every rock.
      const open = counting([disc(-130, -130)]);
      chunk(open.counted);
      expect(open.counter.checks).toBeGreaterThan(0);
      expect(open.counter.checks).toBeLessThanOrEqual(3 * 48);
      const blocked = counting(oneQuadrant);
      chunk(blocked.counted);
      expect(blocked.counter.checks).toBeGreaterThan(3 * 48);
      expect(blocked.counter.checks).toBeLessThanOrEqual((1 + ROCK_ARRANGEMENTS.length) * 3 * 48);
    });
  });

  it("plans each kind from its own streams, so other kinds do not shift its requests", () => {
    const alone = { ...rules, bands: [{ ...band, enemies: [], rocks: [band.rocks[1]!] }] };
    for (const seed of SEEDS) {
      expect(planRegion(alone, seeds(seed), region).report.kinds.small!.requested).toBe(
        planRegion(rules, seeds(seed), region).report.kinds.small!.requested,
      );
    }
  });

  it("selects each chunk's band by its centre's distance from the galactic centre", () => {
    const far = { ...band, enemies: [], moving: [], rocks: [{ ...band.rocks[0]!, kind: "far" }] };
    const near = { ...band, enemies: [], moving: [], rocks: [band.rocks[1]!] };
    const banded = { ...rules, bands: [near, { ...far, from: 600 }] };
    const plan = planRegion(banded, seeds(1), region);
    for (const placement of plan.placements) {
      // Chunk centres at (+-256, +-256) lie 362 from the centre; every other is beyond 800.
      expect(placement.kind).toBe(
        ["-1,-1", "-1,0", "0,-1", "0,0"].includes(placement.chunk) ? "small" : "far",
      );
    }
  });

  it("wraps distances to zones across the world seam", () => {
    const side = 512 * 10;
    const seam: ExclusionZone = {
      applies: ["rock", "enemy"],
      rule: "seam",
      shape: { kind: "disc", radius: 400, x: side / 2 - 10, y: 0 },
    };
    const wrapped = { ...rules, worldSide: side };
    const plan = planRegion(wrapped, seeds(1), {
      ...region,
      cell: { x: -6, y: -1 },
      exclusions: [seam],
    });
    for (const placement of plan.placements) {
      const offset = (((placement.x - (side / 2 - 10)) % side) + side) % side;
      const dx = Math.min(offset, side - offset);
      expect(Math.hypot(dx, placement.y)).toBeGreaterThanOrEqual(400 + placement.radius);
    }
    expect(Object.values(plan.report.kinds).some((kind) => (kind.rejections.seam ?? 0) > 0)).toBe(
      true,
    );
  });
});

describe("clumps", () => {
  const CLUMP = {
    chance: 0.4,
    counts: [3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 8],
    gap: 30,
    kind: "clump",
    radius: 350,
    scattered: 0.65,
    sizes: { huge: 0.02, large: 0.1, medium: 0.33, small: 0.55 },
    spill: "spill",
    spillNeighbours: 8,
  } as const;
  const SIDE = 512 * 16;
  const shapes = [
    { id: "s", radius: 15, size: "small", weight: 0.4 },
    { id: "m", radius: 32, size: "medium", weight: 0.35 },
    { id: "l", radius: 60, size: "large", weight: 0.2 },
    { id: "h", radius: 100, size: "huge", weight: 0.05 },
  ] as const;
  const slot = { clump: CLUMP, density: 6, kind: "slot", shapes, tries: 48 };
  const clumped: SpawnRules = {
    ...rules,
    bands: [
      {
        enemies: [],
        from: 0,
        moving: [],
        rocks: [{ density: 0.3, kind: "feature", shapes: [shapes[2]], tries: 48 }, slot],
      },
    ],
    gap: 20,
    worldSide: SIDE,
  };
  const grid = periodicWorldGrid(clumped, clumped.chunkSize);
  const alone = (cell: Vec, seed = 5, exclusions: readonly ExclusionZone[] = []) =>
    planRegion(clumped, seeds(seed), { cell, columns: 1, exclusions, rows: 1 });
  const cells = (x0: number, y0: number, columns: number, rows: number): Vec[] =>
    Array.from({ length: columns * rows }, (_, index) => ({
      x: x0 + (index % columns),
      y: y0 + Math.floor(index / columns),
    }));
  const expectClear = (placements: readonly SpawnPlacement[]) => {
    for (const [a, b] of pairs(placements)) {
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(
        a.radius + b.radius + clumped.gap - 1e-6,
      );
    }
  };

  it("seeds varied clumps with capped sizes and their own gap, and spills blocked rocks", () => {
    let holding = 0;
    let outside = 0;
    let spilled = 0;
    let landedAway = 0;
    const landed = new Set<string>();
    const composition = new Map<string, SpawnPlacement[]>();
    const sizes = new Set<number>();
    const record = (source: string, rock: SpawnPlacement) => {
      const group = composition.get(source) ?? [];
      group.push(rock);
      composition.set(source, group);
    };
    let requestedSpills = 0;
    const all = cells(-8, -8, 16, 16);
    for (const cell of all) {
      const key = worldCellKey(grid, cell);
      const plan = alone(cell);
      const seeded = randomStream(5, `spawn:clump:${key}:clump`);
      const holds = seeded() < CLUMP.chance;
      const origin = { x: cell.x * grid.pitch + grid.phase, y: cell.y * grid.pitch + grid.phase };
      const centre = { x: origin.x + seeded() * grid.pitch, y: origin.y + seeded() * grid.pitch };
      const request =
        CLUMP.counts[
          randomInt(randomStream(5, `spawn:clump:${key}:count`), 0, CLUMP.counts.length)
        ]!;
      const report = plan.report.kinds.clump;
      expect(plan.report.kinds.slot!.requested).toBe(
        chanceRound(randomStream(5, `spawn:slot:${key}:count`), slot.density * CLUMP.scattered),
      );
      // Spilled rocks land inside the lanes of the chunk that places them, their own clump's
      // chunk or a neighbour's.
      for (const rock of plan.placements.filter(({ kind }) => kind === "spill")) {
        spilled++;
        landedAway += Number(rock.id.split(":")[2] !== key);
        expect(landed.has(rock.id), rock.id).toBe(false);
        landed.add(rock.id);
        record(rock.id.split(":")[2]!, rock);
        for (const [at, from] of [
          [rock.x, origin.x],
          [rock.y, origin.y],
        ] as const) {
          expect(at - from).toBeGreaterThanOrEqual(rock.radius + clumped.corridor!);
          expect(from + grid.pitch - at).toBeGreaterThanOrEqual(rock.radius + clumped.corridor!);
        }
      }
      const rocks = plan.placements.filter(({ kind }) => kind === "clump");
      if (!holds) {
        expect(report).toBeUndefined();
        continue;
      }
      holding++;
      expect(report!.requested).toBe(request);
      expect(report!.delivered + report!.dropped).toBe(report!.requested);
      sizes.add(request);
      // Every clump rock without room is requested again as a spill.
      expect(plan.report.kinds.spill?.requested ?? 0).toBe(report!.dropped);
      requestedSpills += report!.dropped;
      for (const [a, b] of pairs(rocks)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
          a.radius + b.radius + CLUMP.gap - 1e-6,
        );
      }
      for (const rock of rocks) {
        record(key, rock);
        expect(Math.hypot(rock.x - centre.x, rock.y - centre.y)).toBeLessThanOrEqual(CLUMP.radius);
        if (
          rock.x < origin.x ||
          rock.y < origin.y ||
          rock.x >= origin.x + grid.pitch ||
          rock.y >= origin.y + grid.pitch
        ) {
          outside++;
        }
      }
    }
    expect(holding / all.length).toBeGreaterThan(0.3);
    expect(holding / all.length).toBeLessThan(0.5);
    expect([...sizes].sort()).toEqual([3, 4, 5, 6, 7, 8]);
    let withHuge = 0;
    let withTwoLarge = 0;
    for (const group of composition.values()) {
      const huge = group.filter(({ size }) => size === "huge").length;
      const large = group.filter(({ size }) => size === "large").length;
      expect(huge).toBeLessThanOrEqual(1);
      expect(large).toBeLessThanOrEqual(huge ? 0 : 2);
      withHuge += Number(huge === 1);
      withTwoLarge += Number(large === 2);
    }
    expect(withHuge).toBeGreaterThan(0);
    expect(withTwoLarge).toBeGreaterThan(0);
    expect(outside).toBeGreaterThan(0);
    // Spills land, some of them in neighbouring chunks, and never more than were requested.
    expect(landedAway).toBeGreaterThan(0);
    expect(spilled).toBeGreaterThan(landedAway);
    expect(spilled).toBeLessThanOrEqual(requestedSpills);
  });

  it("plans each chunk the same alone, in a region or across the seam, in any order", () => {
    const block = cells(-2, -2, 6, 6);
    const own = (plan: SpawnPlan, key: string) =>
      plan.placements.filter((placement) => placement.chunk === key);
    const together = planRegion(clumped, seeds(5), {
      cell: { x: -2, y: -2 },
      columns: 6,
      exclusions: [],
      rows: 6,
    });
    const forward = block.map((cell) => alone(cell));
    const backward = [...block]
      .reverse()
      .map((cell) => alone(cell))
      .reverse();
    expect(backward).toEqual(forward);
    block.forEach((cell, index) => {
      const plan = forward[index]!;
      expect(own(together, worldCellKey(grid, cell))).toEqual(plan.placements);
      // The alias one world side away plans the same rocks, shifted by the side.
      const alias = alone({ x: cell.x + 16, y: cell.y - 16 });
      expect(alias.report).toEqual(plan.report);
      expect(alias.placements.map(({ id }) => id)).toEqual(plan.placements.map(({ id }) => id));
      alias.placements.forEach((placement, rock) => {
        expect(placement.x - SIDE).toBeCloseTo(plan.placements[rock]!.x, 9);
        expect(placement.y + SIDE).toBeCloseTo(plan.placements[rock]!.y, 9);
      });
    });
  });

  it("keeps every rock clear of every other across chunks and the seam", () => {
    let conflicts = 0;
    // Columns -10 to -5 straddle the seam between columns 7 and -8.
    for (const x0 of [-10, 2]) {
      const plans = cells(x0, 0, 6, 6).map((cell) => alone(cell, 9));
      conflicts += plans.reduce(
        (sum, plan) => sum + (plan.report.kinds.clump?.rejections[SPAWN_RULE.clump] ?? 0),
        0,
      );
      expectClear(plans.flatMap((plan) => plan.placements));
    }
    // Neighbouring clumps met, and each kept to its own side of their centres' bisector.
    expect(conflicts).toBeGreaterThan(0);
  });

  // A chunk planned as flight plans it: with every chunk its rocks depend on around it.
  const DEPTH = clumpDepth(clumped) + 1;
  const around = (
    cell: Vec,
    options: {
      readonly exclusions?: readonly ExclusionZone[];
      readonly memo?: SpawnMemo;
      readonly reportExclusions?: readonly ExclusionZone[];
    } = {},
  ) =>
    planRegion(clumped, seeds(5), {
      cell: { x: cell.x - DEPTH, y: cell.y - DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions: options.exclusions ?? [],
      report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
      ...(options.memo ? { memo: options.memo } : {}),
      ...(options.reportExclusions ? { reportExclusions: options.reportExclusions } : {}),
    });
  const expectPlan = (actual: SpawnPlan, expected: SpawnPlan) => {
    expect(actual.report).toEqual(expected.report);
    expect(actual.placements.map(({ id }) => id)).toEqual(expected.placements.map(({ id }) => id));
    actual.placements.forEach((placement, index) => {
      const other = expected.placements[index]!;
      expect(placement.x, placement.id).toBeCloseTo(other.x, 6);
      expect(placement.y, placement.id).toBeCloseTo(other.y, 6);
    });
  };

  it("reuses a memo's layers and plans each chunk as it would without one", () => {
    const memo = new SpawnMemo();
    // Columns 4 to 9 cross the seam between columns 7 and -8, in both directions.
    const row = [4, 5, 6, 7, 8, 9].map((x) => ({ x, y: 1 }));
    for (const cell of [...row, ...[...row].reverse()]) {
      expectPlan(around(cell, { memo }), around(cell));
    }
    expect(memo.size).toBeGreaterThanOrEqual((2 * DEPTH - 1) ** 2);
    // A plan from another seed starts again rather than reuse the memo's layers.
    const other = planRegion(clumped, seeds(6), {
      cell: { x: -DEPTH, y: -DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions: [],
      memo,
      report: { cell: { x: 0, y: 0 }, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
    });
    expect(other).toEqual(
      planRegion(clumped, seeds(6), {
        cell: { x: -DEPTH, y: -DEPTH },
        columns: 2 * DEPTH + 1,
        exclusions: [],
        report: { cell: { x: 0, y: 0 }, columns: 1, neighbours: ["enemies"], rows: 1 },
        rows: 2 * DEPTH + 1,
      }),
    );
  });

  it("warms a region's layers a few at a time for the same plan as without warming", () => {
    const cell = { x: 2, y: 2 };
    const neighbour = { x: 1, y: 2 };
    const regionOf = (memo: SpawnMemo, exclusions: readonly ExclusionZone[] = []): SpawnRegion => ({
      cell: { x: cell.x - DEPTH, y: cell.y - DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions,
      memo,
      report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
    });
    // Two memos with the same past; one plans the region whole, a copy of the other warms it.
    const whole = new SpawnMemo();
    const kept = new SpawnMemo();
    around(neighbour, { memo: whole });
    around(neighbour, { memo: kept });
    const warmed = kept.clone();
    expect(warmRegion(clumped, seeds(5), regionOf(warmed), 0)).toBe(false);
    let calls = 1;
    while (!warmRegion(clumped, seeds(5), regionOf(warmed), 2)) {
      calls++;
    }
    expect(calls).toBeGreaterThan(2);
    const plan = planRegion(clumped, seeds(5), regionOf(whole));
    expect(planRegion(clumped, seeds(5), regionOf(warmed))).toEqual(plan);
    // Both memos hold the same layers after it.
    const next = { x: 3, y: 2 };
    expect(around(next, { memo: warmed })).toEqual(around(next, { memo: whole }));
    // The memo the copy came from is as it was.
    expect(planRegion(clumped, seeds(5), regionOf(kept))).toEqual(plan);
  });

  it("plans only the layers a moving zone changes, for the same plan as without a memo", () => {
    const cell = { x: 2, y: 2 };
    const rock = around(cell).placements.find(({ kind }) => kind === "clump")!;
    // A zone that crosses the rock and leaves it behind.
    const zoned = (step: number): SpawnRegion => ({
      cell: { x: cell.x - DEPTH, y: cell.y - DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions: [
        {
          applies: ["rock"],
          rule: "protected",
          shape: { kind: "disc", radius: 20, x: rock.x - 90 + 30 * step, y: rock.y },
        },
      ],
      report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
    });
    const layersOf = (region: SpawnRegion) => {
      let calls = 1;
      while (!warmRegion(clumped, seeds(5), region, 1)) {
        calls++;
      }
      return calls;
    };
    const memo = new SpawnMemo();
    const all = layersOf({ ...zoned(0), memo });
    const plans = Array.from({ length: 8 }, (_, step) => {
      const plan = planRegion(clumped, seeds(5), { ...zoned(step), memo });
      expect(plan, `step ${step}`).toEqual(planRegion(clumped, seeds(5), zoned(step)));
      return plan;
    });
    const held = plans.map(({ placements }) =>
      placements.some(({ id, x, y }) => id === rock.id && x === rock.x && y === rock.y),
    );
    expect(held).toContain(false);
    expect(held).toContain(true);
    expect(layersOf({ ...zoned(8), memo: memo.clone() })).toBeLessThan(all / 3);
  });

  it("keeps the layers planned from one that comes out the same", () => {
    const cell = { x: 2, y: 2 };
    const size = clumped.chunkSize;
    const region = (exclusions: readonly ExclusionZone[]): SpawnRegion => ({
      cell: { x: cell.x - DEPTH, y: cell.y - DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions,
      report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
    });
    const memo = new SpawnMemo();
    const plain = planRegion(clumped, seeds(5), { ...region([]), memo });
    // Small zones across the chunk where rocks were tried and none was placed.
    const counts = [0.05, 0.15, 0.25, 0.45, 0.55].map((across) => {
      const zone: ExclusionZone = {
        applies: ["rock"],
        rule: "protected",
        shape: {
          kind: "disc",
          radius: 1,
          x: (cell.x + across) * size,
          y: (cell.y + 0.75) * size,
        },
      };
      const zoned = region([zone]);
      const { placements } = planRegion(clumped, seeds(5), zoned);
      expect(placements).toEqual(plain.placements);
      let layers = 0;
      const copy = memo.clone();
      while (!warmRegion(clumped, seeds(5), { ...zoned, memo: copy }, 1)) {
        layers++;
      }
      return layers;
    });
    // Without the kept state, up to 15 layers planned from the changed ones follow.
    expect(Math.min(...counts)).toBeGreaterThan(0);
    expect(Math.max(...counts)).toBeLessThanOrEqual(2);
  });

  it("plans a chunk's rocks again when a zone that covered it leaves", () => {
    const open = { ...clumped, openArea: true };
    const cell = { x: 2, y: 2 };
    const size = open.chunkSize;
    const cover: ExclusionZone = {
      applies: ["rock"],
      rule: "protected",
      shape: { kind: "disc", radius: size, x: 2.5 * size, y: 2.5 * size },
    };
    const region = (exclusions: readonly ExclusionZone[]): SpawnRegion => ({
      cell: { x: cell.x - DEPTH, y: cell.y - DEPTH },
      columns: 2 * DEPTH + 1,
      exclusions,
      report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
      rows: 2 * DEPTH + 1,
    });
    const slots = ({ placements }: SpawnPlan) => placements.filter(({ kind }) => kind === "slot");
    const memo = new SpawnMemo();
    expect(slots(planRegion(open, seeds(5), { ...region([cover]), memo }))).toEqual([]);
    const uncovered = planRegion(open, seeds(5), { ...region([]), memo });
    expect(slots(uncovered)).not.toEqual([]);
    expect(uncovered).toEqual(planRegion(open, seeds(5), region([])));
  });

  it("forgets a memo's layers near a zone that joins or leaves the region's zones", () => {
    const memo = new SpawnMemo();
    const cell = { x: 2, y: 2 };
    const plain = around(cell, { memo });
    const neighbour = around({ x: 3, y: 2 }, { memo });
    const zones = [plain, neighbour].map((plan): ExclusionZone => {
      const rock = plan.placements.find(({ kind }) => kind === "slot" || kind === "clump")!;
      return {
        applies: ["rock"],
        rule: "protected",
        shape: { kind: "disc", radius: 40, x: rock.x, y: rock.y },
      };
    });
    const zoned = around(cell, { exclusions: zones, memo });
    expectPlan(zoned, around(cell, { exclusions: zones }));
    expect(
      (zoned.report.kinds.slot!.rejections.protected ?? 0) +
        (zoned.report.kinds.clump?.rejections.protected ?? 0),
    ).toBeGreaterThan(0);
    expectPlan(around(cell, { memo }), plain);
  });

  it("drops the report's rocks inside its own zones and leaves every other plan alone", () => {
    const cell = { x: 1, y: -3 };
    const plain = around(cell);
    const rock = plain.placements.find(({ kind }) => kind === "slot")!;
    const clearance: ExclusionZone = {
      applies: ["rock", "moving"],
      rule: "clearance",
      shape: { kind: "disc", radius: 1, x: rock.x, y: rock.y },
    };
    const cleared = around(cell, { reportExclusions: [clearance] });
    expect(cleared.placements).toEqual(plain.placements.filter(({ id }) => id !== rock.id));
    expect(cleared.report.kinds.slot!.drops.clearance).toBe(1);
    const next = { x: cell.x + 1, y: cell.y };
    expect(around(next, { reportExclusions: [clearance] })).toEqual(around(next));
  });

  it("places clump rocks around zones elsewhere in the clump's disc", () => {
    const cell = cells(-8, -8, 16, 16).find(
      (candidate) => (alone(candidate).report.kinds.clump?.delivered ?? 0) > 4,
    )!;
    const rocks = alone(cell).placements.filter(({ kind }) => kind === "clump");
    const disc = { kind: "disc", radius: 80, x: rocks[0]!.x, y: rocks[0]!.y } as const;
    const moved = alone(cell, 5, [{ applies: ["rock"], rule: "protected", shape: disc }]);
    const kept = moved.placements.filter(({ kind }) => kind === "clump");
    expect(moved.report.kinds.clump!.rejections.protected).toBeGreaterThan(0);
    expect(kept.length).toBe(rocks.length);
    for (const rock of kept) {
      expect(Math.hypot(rock.x - disc.x, rock.y - disc.y)).toBeGreaterThanOrEqual(
        disc.radius + rock.radius,
      );
    }
  });
});

describe("planRegion input validation", () => {
  const shapes = [
    { id: "s", radius: 15, size: "small", weight: 0.4 },
    { id: "m", radius: 32, size: "medium", weight: 0.35 },
    { id: "l", radius: 60, size: "large", weight: 0.2 },
    { id: "h", radius: 100, size: "huge", weight: 0.05 },
  ] as const;
  const clump = {
    chance: 0.4,
    counts: [3, 5, 8],
    gap: 30,
    kind: "clump",
    radius: 350,
    scattered: 0.65,
    sizes: { huge: 0.02, large: 0.1, medium: 0.33, small: 0.55 },
    spill: "spill",
    spillNeighbours: 8,
  } as const;
  const slot = { clump, density: 6, kind: "slot", shapes, tries: TRIES };
  const valid: SpawnRules = {
    ...rules,
    bands: [{ ...band, rocks: [...band.rocks, slot] }],
    lattice: { cell: 1024, occupancy: 0.5, spacing: 512 },
  };
  type Input = { readonly region?: SpawnRegion; readonly rules?: SpawnRules };
  const withBand = (change: Partial<SpawnBand>): Input => ({
    rules: { ...valid, bands: [{ ...valid.bands[0]!, ...change }] },
  });
  const withSlot = (change: Partial<typeof slot>): Input =>
    withBand({ rocks: [...band.rocks, { ...slot, ...change }] });
  const withClump = (change: Partial<Record<keyof typeof clump, unknown>>): Input =>
    withSlot({ clump: { ...clump, ...change } as typeof clump });
  const withRules = (change: Partial<SpawnRules>): Input => ({ rules: { ...valid, ...change } });
  const withRegion = (change: Partial<SpawnRegion>): Input => ({
    region: { ...region, ...change },
  });

  it("accepts the rules and region every refusal below departs from", () => {
    expect(() => planRegion(valid, seeds(1), region)).not.toThrow();
  });

  it.each<[input: string, subject: string, Input]>([
    [
      "two clump targets in one band",
      "more than one clump in a band",
      withBand({ rocks: [slot, slot] }),
    ],
    ["a clump chance above 1", "clump.chance", withClump({ chance: 1.5 })],
    ["a negative scattered share", "clump.scattered", withClump({ scattered: -0.1 })],
    ["no clump counts", "clump.counts", withClump({ counts: [] })],
    ["a fractional clump count", "clump.counts", withClump({ counts: [4.5] })],
    ["a clump count below 3", "clump.counts", withClump({ counts: [2] })],
    ["a clump count above 8", "clump.counts", withClump({ counts: [9] })],
    ["a negative clump gap", "clump.gap", withClump({ gap: -1 })],
    ["a clump radius that is not a number", "clump.radius", withClump({ radius: Number.NaN })],
    [
      "a fractional spill neighbour count",
      "clump.spillNeighbours",
      withClump({ spillNeighbours: 1.5 }),
    ],
    ["more than 8 spill neighbours", "clump.spillNeighbours", withClump({ spillNeighbours: 9 })],
    [
      "a size weight above 1",
      "clump.sizes weights",
      withClump({ sizes: { huge: 0, large: -0.5, medium: 0, small: 1.5 } }),
    ],
    [
      "size weights that do not sum to 1",
      "clump.sizes weights",
      withClump({ sizes: { huge: 0.02, large: 0.1, medium: 0.33, small: 0.45 } }),
    ],
    [
      "no small or medium weight",
      "clump.sizes weights",
      withClump({ sizes: { huge: 0, large: 1, medium: 0, small: 0 } }),
    ],
    [
      "a huge weight that fills the largest clump with no large rock",
      "clump.sizes against clump.counts",
      withClump({ counts: [4], sizes: { huge: 0.25, large: 0, medium: 0.25, small: 0.5 } }),
    ],
    [
      "a large weight above two per remaining rock of the largest clump",
      "clump.sizes against clump.counts",
      withClump({ sizes: { huge: 0, large: 0.5, medium: 0.25, small: 0.25 } }),
    ],
    [
      "a weighted size with no shape",
      "clump.sizes without a shape",
      withSlot({ shapes: shapes.slice(0, 3) as unknown as typeof shapes }),
    ],
    [
      "a moving speed range that runs backwards",
      "moving speed",
      withBand({ moving: [{ ...band.moving[0]!, speed: { large: [80, 10], small: [10, 80] } }] }),
    ],
    [
      "a negative least moving speed",
      "moving speed",
      withBand({ moving: [{ ...band.moving[0]!, speed: { large: [-1, 80], small: [10, 80] } }] }),
    ],
    ["a fractional column count", "region columns, rows and cell", withRegion({ columns: 1.5 })],
    [
      "a fractional region cell",
      "region columns, rows and cell",
      withRegion({ cell: { x: 0.5, y: 0 } }),
    ],
    ["a target with no tries", "tries", withSlot({ tries: 0 })],
    ["a negative column count", "region columns and rows", withRegion({ columns: -1 })],
    ["a negative row count", "region columns and rows", withRegion({ rows: -1 })],
    ["a negative gap", "gap, search, corridor and blend", withRules({ gap: -1 })],
    ["a negative search", "gap, search, corridor and blend", withRules({ search: -1 })],
    ["a negative corridor", "gap, search, corridor and blend", withRules({ corridor: -1 })],
    ["a negative blend", "gap, search, corridor and blend", withRules({ blend: -1 })],
    [
      "a lattice cell of 0",
      "lattice",
      withRules({ lattice: { cell: 0, occupancy: 0.5, spacing: 0 } }),
    ],
    [
      "a negative lattice spacing",
      "lattice",
      withRules({ lattice: { cell: 1024, occupancy: 0.5, spacing: -1 } }),
    ],
    [
      "a lattice spacing wider than its cell",
      "lattice",
      withRules({ lattice: { cell: 1024, occupancy: 0.5, spacing: 2048 } }),
    ],
    [
      "a negative lattice occupancy",
      "lattice",
      withRules({ lattice: { cell: 1024, occupancy: -0.1, spacing: 512 } }),
    ],
    [
      "a lattice occupancy above 1",
      "lattice",
      withRules({ lattice: { cell: 1024, occupancy: 1.5, spacing: 512 } }),
    ],
    ["no bands", "bands", withRules({ bands: [] })],
    ["a first band that starts past 0", "bands", withBand({ from: 100 })],
    [
      "bands that do not start farther out in turn",
      "bands",
      withRules({ bands: [valid.bands[0]!, { ...valid.bands[0]!, from: 0 }] }),
    ],
    [
      "an order with a fourth pass",
      "order",
      withRules({ order: ["enemies", "rocks", "moving", "moving"] as never }),
    ],
    [
      "an order that leaves the enemy pass out",
      "order",
      withRules({ order: ["rocks", "moving", "moving"] }),
    ],
    [
      "an order that moves rocks before placing them",
      "order",
      withRules({ order: ["moving", "rocks", "enemies"] }),
    ],
  ])("refuses %s, naming %s", (_input, subject, input) => {
    let refusal: unknown;
    try {
      planRegion(input.rules ?? valid, seeds(1), input.region ?? region);
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(RangeError);
    expect((refusal as RangeError).message).toBe(`Invalid spawn rules or region: ${subject}`);
  });
});
