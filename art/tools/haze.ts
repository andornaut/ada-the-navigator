// Backdrop haze: a per-galaxy, screen-fixed layer of flat field-coloured steps between the field
// background and the dust specks. Andromeda's is two logarithmic spiral arms round a core.
// Usage: node art/tools/haze.ts writes public/art/{galaxy}/haze.png and haze.json, replaces the
// `{galaxy}-haze` entry and links `backdropHaze` in that galaxy's manifest. Contract:
// art/galaxies.md (Backdrop haze).
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { blankImage } from "@andornaut/art-kit/build/rgbaImage";

import { unit } from "./backdrop-field.ts";
import { type GALAXIES, linkData, replaceEntries } from "./manifest.ts";
import { rgb } from "./oklab.ts";
import { writePng } from "./paint.ts";
import { json } from "./projection.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const fields = JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
  galaxies: Record<string, { colors: Record<string, string> }>;
};

// Logical px per texel: the steps' edges carry supersampled coverage, so half resolution under
// linear filtering keeps them crisp.
const SCALE = 2;
// The texture covers the 720 by 360 play view with a margin on every side.
const WIDTH = 960;
const HEIGHT = 480;

// One flat step: its colour at `alpha` over the steps before it, covering the union of the two
// arms (`width` px wide at the core end, out to `turn` radians, `phase` radians ahead) and the
// core ellipse with radii `rx`, `ry`.
type Step = {
  colour: string;
  alpha: number;
  arm: { width: number; turn: number; phase: number };
  core: { rx: number; ry: number };
};
type Haze = {
  galaxy: (typeof GALAXIES)[number];
  // The spiral's centre in texture logical px.
  centre: readonly [number, number];
  // Arm radius r0 * exp(growth * t) for t in [0, turn] radians, squashed vertically by `squash`;
  // an arm's width tapers to `taper` of itself at t = `turn`.
  r0: number;
  growth: number;
  turn: number;
  squash: number;
  taper: number;
  // Each arm is drawn once per phase in `phases`, offset by its step's own `phase`.
  phases: readonly number[];
  // Every edge moves by up to `wobble` of its distance, by value noise at `grain` px on `seed`.
  seed: number;
  wobble: number;
  grain: number;
  steps: readonly Step[];
};

const field = (galaxy: string, role: string) => fields.galaxies[galaxy]!.colors[role]!;

const hazes: Haze[] = [
  {
    galaxy: "andromeda",
    // The core sits at (540, 126) of the play view: three quarters across, a third down.
    centre: [660, 186],
    r0: 36,
    growth: 0.42,
    turn: 4.2,
    squash: 0.55,
    taper: 0.45,
    phases: [0, Math.PI],
    // Andromeda's backdrop seed (art/tools/backdrop.ts).
    seed: 3962480382,
    wobble: 0.08,
    grain: 36,
    steps: [
      {
        colour: field("andromeda", "environment"),
        alpha: 0.4,
        arm: { width: 150, turn: 4.2, phase: 0 },
        core: { rx: 150, ry: 86 },
      },
      {
        colour: field("andromeda", "environment"),
        alpha: 0.8,
        arm: { width: 80, turn: 3.6, phase: 0 },
        core: { rx: 92, ry: 52 },
      },
      {
        colour: field("andromeda", "environmentDetail"),
        alpha: 0.4,
        arm: { width: 44, turn: 2.5, phase: 0.25 },
        core: { rx: 40, ry: 22 },
      },
    ],
  },
];

const tw = WIDTH / SCALE;
const th = HEIGHT / SCALE;

/** Seeded value noise in [-1, 1] at `grain` px, smoothstep between lattice values. */
function noise(seed: number, x: number, y: number, grain: number, salt: string) {
  const [i, j] = [Math.floor(x / grain), Math.floor(y / grain)];
  const [fx, fy] = [
    easeProgress("smoothstep", x / grain - i),
    easeProgress("smoothstep", y / grain - j),
  ];
  const at = (a: number, b: number) => unit(seed, `${a},${b}`, salt);
  return (
    ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) +
      (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy) *
      2 -
    1
  );
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const [ex, ey] = [bx - ax, by - ay];
  const t = clamp01(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey));
  return Math.hypot(px - ax - t * ex, py - ay - t * ey);
}

/**
 * Each arm's distance over its half width at the texel corners, (tw + 1) by (th + 1): under 1
 * inside an arm `width` px wide at its core end. Bilinear between corners gives the field at any
 * point.
 */
function armField(haze: Haze, { width, turn, phase }: Step["arm"]): Float64Array {
  const [ox, oy] = haze.centre;
  const spines = haze.phases.map((start) => {
    const points: [number, number, number][] = [];
    for (let t = 0; t <= turn + 1e-9; t += 0.05) {
      const radius = haze.r0 * Math.exp(haze.growth * t);
      const angle = t + start + phase;
      const half = (width / 2) * (1 - (1 - haze.taper) * (t / haze.turn));
      points.push([
        ox + radius * Math.cos(angle),
        oy + haze.squash * radius * Math.sin(angle),
        half,
      ]);
    }
    return points;
  });
  const out = new Float64Array((tw + 1) * (th + 1));
  for (let j = 0; j <= th; j++) {
    for (let i = 0; i <= tw; i++) {
      const [x, y] = [i * SCALE, j * SCALE];
      let best = Infinity;
      for (const points of spines) {
        for (let k = 1; k < points.length; k++) {
          const [a, b] = [points[k - 1]!, points[k]!];
          const d = segmentDistance(x, y, a[0], a[1], b[0], b[1]) / ((a[2] + b[2]) / 2);
          best = Math.min(best, d);
        }
      }
      out[j * (tw + 1) + i] = best;
    }
  }
  return out;
}

function render(haze: Haze) {
  // Premultiplied RGBA, 0 to 1, built step over step.
  const [r, g, b, a] = [0, 1, 2, 3].map(() => new Float64Array(tw * th));
  const [ox, oy] = haze.centre;
  for (const step of haze.steps) {
    const arms = armField(haze, step.arm);
    const [cr, cg, cb] = rgb(step.colour).map((v) => v / 255);
    for (let j = 0; j < th; j++) {
      for (let i = 0; i < tw; i++) {
        let hits = 0;
        for (let s = 0; s < 16; s++) {
          const [u, v] = [((s % 4) + 0.5) / 4, (Math.floor(s / 4) + 0.5) / 4];
          const [x, y] = [(i + u) * SCALE, (j + v) * SCALE];
          const c = (q: number, p: number) => arms[(j + p) * (tw + 1) + i + q]!;
          const arm =
            (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
          const core = Math.hypot((x - ox) / step.core.rx, (y - oy) / step.core.ry);
          const grain =
            0.7 * noise(haze.seed, x, y, haze.grain, "haze-1") +
            0.3 * noise(haze.seed, x, y, haze.grain / 2.3, "haze-2");
          const wobble = 1 + haze.wobble * grain;
          if (Math.min(arm, core) * wobble < 1) {
            hits++;
          }
        }
        const p = j * tw + i;
        const k = (hits / 16) * step.alpha;
        r![p] = cr! * k + r![p]! * (1 - k);
        g![p] = cg! * k + g![p]! * (1 - k);
        b![p] = cb! * k + b![p]! * (1 - k);
        a![p] = k + a![p]! * (1 - k);
      }
    }
  }
  const image = blankImage(tw, th);
  for (let i = 0; i < tw * th; i++) {
    const alpha = a![i]!;
    const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    const un = (v: number) => (alpha > 1e-6 ? v / alpha : 0);
    image.data.set([byte(un(r![i]!)), byte(un(g![i]!)), byte(un(b![i]!)), byte(alpha)], i * 4);
  }
  return image;
}

for (const haze of hazes) {
  const id = `${haze.galaxy}-haze`;
  const path = `/art/${haze.galaxy}/haze.png`;
  writePng(`${art}${haze.galaxy}/haze.png`, render(haze));
  writeFileSync(
    `${art}${haze.galaxy}/haze.json`,
    json({
      version: 1,
      asset: id,
      layer: "backdrop",
      anchor: "view",
      parallax: 0,
      filter: "linear",
    }),
  );
  replaceEntries(
    haze.galaxy,
    (entry) => entry === id,
    [
      {
        id,
        path,
        width: tw,
        height: th,
        displayWidth: WIDTH,
        displayHeight: HEIGHT,
        facing: "fixed",
        pivot: { x: 0.5, y: 0.5 },
      },
    ],
    (entry) =>
      entry.startsWith("enemy-") || entry.startsWith("craft-") || entry.includes("portrait"),
  );
  linkData(haze.galaxy, { backdropHaze: `/art/${haze.galaxy}/haze.json` });
}
