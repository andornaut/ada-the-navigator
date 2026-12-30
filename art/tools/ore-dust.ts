// The dim purple dust round Cartwheel's ore fields (art/cartwheel-props.md "Ore dust"): small
// solid specks that glint. Writes public/art/cartwheel/ore-dust.json and links it from
// Cartwheel's manifest as `oreDust`.
// Usage: node art/tools/ore-dust.ts
import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { format, resolveConfig } from "prettier";

import { linkData } from "./manifest.ts";
import { json } from "./projection.ts";

// World units. Ordinary rocks keep 600 clear of a field's centre, so the dust ends inside that.
const RADIUS = 590;
// The specks gather along unseen streaks that curl round the field.
const STREAKS = { count: 26, ring: [150, 500], half: [70, 150], slim: 0.24 } as const;
const SPECKS = { count: 420, half: [1.5, 3], spread: 1.2 } as const;
// Solid colours, `[dim, lit]`: the ore's purple laid over Cartwheel's field by hand, and the ore.
const TONES = [
  ["#ae7f92", "#d481b9"],
  ["#a0728a", "#c474ab"],
] as const;

const rnd = seededRandom(1931);
const between = ([a, b]: readonly [number, number]) => a + rnd() * (b - a);
const r1 = (value: number) => Math.round(value * 10) / 10 + 0;

// Each streak lies along the field's round, its middle even by angle and by area.
const streaks = Array.from({ length: STREAKS.count }, (_, i) => {
  const [near, far] = STREAKS.ring;
  const angle = i * 2.39996 + (rnd() - 0.5) * 0.4;
  const away = Math.sqrt(near ** 2 + ((i + 0.5) / STREAKS.count) * (far ** 2 - near ** 2));
  const half = between(STREAKS.half);
  const turn = angle + Math.PI / 2 + (rnd() - 0.5) * 0.5;
  // A point `a` along the streak and `b` across it, in shares of its half length and width.
  const at = (a: number, b: number): [number, number] => {
    const [along, across] = [a * half, b * half * STREAKS.slim];
    const x = Math.cos(angle) * away + along * Math.cos(turn) - across * Math.sin(turn);
    const y = Math.sin(angle) * away + along * Math.sin(turn) + across * Math.cos(turn);
    const pull = Math.min(1, RADIUS / Math.hypot(x, y));
    return [r1(x * pull), r1(y * pull)];
  };
  return { at, half };
});

// `[x, y, tone, half, phase]`: each speck near one streak, more on the longer ones.
const total = streaks.reduce((sum, { half }) => sum + half, 0);
const specks = streaks.flatMap(({ at, half }) =>
  Array.from({ length: Math.round((SPECKS.count * half) / total) }, () => {
    const [a, b] = [rnd() + rnd() - 1, rnd() + rnd() + rnd() - 1.5];
    const [x, y] = at(a * SPECKS.spread, b * 3 * SPECKS.spread);
    return [x, y, rnd() < 0.55 ? 0 : 1, r1(between(SPECKS.half)), Math.floor(rnd() * 100) / 100];
  }),
);

const path = fileURLToPath(new URL("../../public/art/cartwheel/ore-dust.json", import.meta.url));
writeFileSync(
  path,
  await format(
    json({
      version: 1,
      radius: RADIUS,
      tones: TONES,
      glint: { seconds: 3.2, lit: 0.12 },
      clearSeconds: 2,
      specks,
    }),
    { ...(await resolveConfig(path)), filepath: path },
  ),
);
linkData("cartwheel", { oreDust: "/art/cartwheel/ore-dust.json" });
