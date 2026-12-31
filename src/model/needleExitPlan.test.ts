import { expect, it } from "vitest";

import { needleCourses } from "./needle/index.ts";
import { needleCadenceSites } from "./needle/routePlan/index.ts";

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
