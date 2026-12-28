import { weaponAt } from "../data/weaponCatalog.ts";

/** Scattershot's pellet count in each of its three staggered rows at `level`. */
export function scatterRowCounts(level: number): [first: number, second: number, third: number] {
  const delays = weaponAt("scattershot", level).pelletDelays!;
  const count = (delay: number | undefined) => delays.filter((entry) => entry === delay).length;
  const [first, second, third] = [...new Set(delays)];
  return [count(first), count(second), count(third)];
}
