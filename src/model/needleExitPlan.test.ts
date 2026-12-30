import { expect, it } from "vitest";

import { needleCourses } from "./needle/index.ts";
import { needleCadenceSites } from "./needle/routePlan/index.ts";
import { NEEDLE_CADENCE, needleCadenceTransmission } from "./needle/runtime/index.ts";

it("offers Crossbow the authored site first, then others farther out, all beyond the Eye's exit", () => {
  const courses = needleCourses({ needle: { anchor: { x: 0, y: 0 }, eyeBend: true }, seed: 173 })!;
  const { gates, guardSite, path } = courses.eye;
  const exit = path.at(-1)!;
  const { point, tangent } = gates.at(-1)!;
  const sites = needleCadenceSites({}, courses, 200);
  const beyond = ({ x, y }: { x: number; y: number }) =>
    (x - point.x) * tangent.x + (y - point.y) * tangent.y;
  const away = ({ x, y }: { x: number; y: number }) => Math.hypot(x - exit.x, y - exit.y);
  expect(sites[0]!.x).toBeCloseTo(guardSite.x);
  expect(sites[0]!.y).toBeCloseTo(guardSite.y);
  expect(sites.length).toBeGreaterThan(20);
  for (const [index, site] of sites.entries()) {
    expect(beyond(site)).toBeGreaterThan(0);
    expect(away(site)).toBeGreaterThanOrEqual(away(sites[Math.max(0, index - 1)]!) - 0.001);
  }
});

it("projects one transmission from either saved outcome and names Archie only after reveal", () => {
  const site = { x: 0, y: 0 };
  expect(needleCadenceTransmission(undefined, false)).toBeNull();
  expect(needleCadenceTransmission({ phase: "active", site }, true)).toBeNull();
  for (const outcome of ["defeated", "salvaged"] as const) {
    const boss = { cacheClaimed: false, outcome, phase: "resolved", site } as const;
    const id = `${NEEDLE_CADENCE.id}:transmission`;
    expect(needleCadenceTransmission(boss, false)).toEqual({
      id,
      text: "Orders from fleet command: Hold the exits. Recover every disk.",
    });
    expect(needleCadenceTransmission(boss, true)).toEqual({
      id,
      text: "Admiral Archie's orders: Hold the exits. Recover every disk.",
    });
  }
});
