// The route map's backdrop (art/route-sky.md): a night sky of flat tones, crisp stars and flat
// stellar phenomena behind the chart, and a pixel ground strip with the afterglow and the grass
// Ada and Penny stand on. The sky is held dark behind every chart mark (the guard), and the build
// fails if a mark's ground is brighter than the guard's cap. art/tools/storybook.ts draws Ada and
// Penny's sprites.
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { blankImage, type RgbaImage } from "@andornaut/art-kit/build/rgbaImage";
import { decodeWebp, encodeLossyWebp } from "@andornaut/art-kit/build/webp";

import { placeEntries } from "./manifest.ts";
import { rgb } from "./oklab.ts";
import { writePng } from "./paint.ts";
import { Random } from "./random.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));

// Each galaxy's phenomenon takes that galaxy's marker hue from galaxies.json, so the sky follows
// a retinted field.
const MARKER: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    (
      JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
        galaxies: Record<string, { marker: string }>;
      }
    ).galaxies,
  ).map(([id, { marker }]) => [id, marker]),
);

// The sky canvas in logical px at 2 image px each. Its top-centre sits on the play view's
// top-centre, so a play view point (x, y) is canvas point (x + SKY.offset, y).
export const SKY = { width: 960, height: 540, density: 2, offset: 120 } as const;
// The ground strip: its bottom on the view's bottom, its centre on the play view's centre. The
// grass line runs `grass` below its top, with the afterglow above it.
export const GROUND = { width: 960, height: 120, density: 2, grass: 86 } as const;
// Ada and Penny on the ground canvas: each sprite's foot centre, left of Earth (play x 160).
export const FIGURES = {
  ada: { x: SKY.offset + 93, y: 112 },
  penny: { x: SKY.offset + 116, y: 112 },
} as const;

// The chart the guard keeps dark, in play view px (art/layout.md "Galaxy selector"): one circular
// arc through the end markers' centres and its top, the six markers at equal angles along it.
export const ARC = { x: 360, halfWidth: 264, ends: 122, top: 46 } as const;
const sag = ARC.ends - ARC.top;
const RADIUS = (ARC.halfWidth ** 2 + sag ** 2) / (2 * sag);
const SPAN = Math.asin(ARC.halfWidth / RADIUS);
const onArc = (angle: number) =>
  [ARC.x + RADIUS * Math.sin(angle), ARC.top + RADIUS * (1 - Math.cos(angle))] as const;
export const CENTRES: readonly (readonly [number, number])[] = Array.from({ length: 6 }, (_, i) =>
  onArc(-SPAN + (i * 2 * SPAN) / 5),
);
// Behind each marker, each label pill (the widest name's pill and 6 to spare each side), every
// leg, and the close X's corner at every view up to the canvas's right edge.
export const GUARD = {
  marker: 21,
  label: { halfWidth: 56, top: 15, bottom: 43 },
  leg: 6,
  corner: { x0: 600, y0: 0, x1: SKY.width - SKY.offset, y1: 56 },
  // The guard's hard edge lies this far outside the footprint, and no star comes within
  // `stars` of the footprint.
  pad: 3,
  stars: 5,
  // Highest WCAG relative luminance behind a mark: 6.5:1 for the #B8B3C9 dashes and "..."
  // labels, and the marks' own floors on their ink backings.
  cap: 0.028,
  // The lowest pre-encode target the WebP headroom search tries.
  floor: 0.024,
} as const;

type Colour = readonly [number, number, number];

const unit = (colour: string): Colour => {
  const [r, g, b] = rgb(colour);
  return [r / 255, g / 255, b / 255];
};
// `colour` added to `under` at `alpha`, clamped.
const add = (under: Colour, colour: Colour, alpha: number): Colour =>
  [0, 1, 2].map((k) => Math.min(1, under[k]! + colour[k]! * alpha)) as unknown as Colour;
// `colour` laid over `under` at `alpha`.
const mix = (under: Colour, colour: Colour, alpha: number): Colour =>
  [0, 1, 2].map((k) => under[k]! * (1 - alpha) + colour[k]! * alpha) as unknown as Colour;

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const luminance = (r: number, g: number, b: number) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

// Float sRGB pixels with optional alpha, written out as bytes.
class Pixels {
  readonly data: Float32Array;
  readonly alpha: Float32Array;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Float32Array(width * height * 3);
    this.alpha = new Float32Array(width * height).fill(1);
  }

  set(i: number, colour: Colour, alpha = 1) {
    this.data.set(colour, i * 3);
    this.alpha[i] = alpha;
  }

  get(i: number): Colour {
    return [this.data[i * 3]!, this.data[i * 3 + 1]!, this.data[i * 3 + 2]!];
  }

  toImage(): RgbaImage {
    const image = blankImage(this.width, this.height);
    for (let i = 0; i < this.width * this.height; i++) {
      const a = Math.round(255 * this.alpha[i]!);
      image.data.set(
        [0, 1, 2]
          .map((k) => (a === 0 ? 0 : Math.round(255 * clamp01(this.data[i * 3 + k]!))))
          .concat(a),
        i * 4,
      );
    }
    return image;
  }
}

// Smooth value noise in [0, 1] on a lattice `cell` logical px apart.
function valueNoise(seed: number, width: number, height: number, cell: number) {
  const random = new Random(seed);
  const cols = Math.ceil(width / cell) + 2;
  const rows = Math.ceil(height / cell) + 2;
  const lattice = Array.from({ length: cols * rows }, () => random.random());
  return (x: number, y: number) => {
    const [gx, gy] = [x / cell, y / cell];
    const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
    const [tx, ty] = [easeProgress("smoothstep", gx - ix), easeProgress("smoothstep", gy - iy)];
    const v = (i: number, j: number) =>
      lattice[Math.min(rows - 1, j) * cols + Math.min(cols - 1, i)]!;
    const top = v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx;
    const bottom = v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

// Inside a rotated ellipse.
const ellipse =
  (cx: number, cy: number, rx: number, ry: number, rot = 0) =>
  (x: number, y: number) => {
    const [c, s] = [Math.cos(rot), Math.sin(rot)];
    const [dx, dy] = [x - cx, y - cy];
    return ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2 <= 1;
  };

/* The sky */

// Flat field steps, top to bottom, the space palette's in-between darkest to its background.
const SKY_TOP = "#1f1a38";
const SKY_BOTTOM = "#292734";
const FIELD_STEPS = 5;
const MILKY_WAY = "#5f4fa3"; // in-between ramp
// The band's flat steps: the alpha each adds over the field, from its density's thresholds.
const BAND = [
  { above: 0.06, alpha: 0.08 },
  { above: 0.13, alpha: 0.15 },
  { above: 0.2, alpha: 0.22 },
] as const;
const STARS = ["#c4afcc", "#dcc3f2", "#9b82d4", "#70ace8", "#8fe0f2", "#f0bd68"] as const;
const STAR_WEIGHTS = [5, 4, 3, 1, 1, 1] as const;

// Play view px to sky canvas px.
const P = (x: number, y: number) => [x + SKY.offset, y] as const;

function weighted(random: Random) {
  const total = STAR_WEIGHTS.reduce((a, b) => a + b, 0);
  let r = random.random() * total;
  for (let i = 0; i < STARS.length; i++) {
    r -= STAR_WEIGHTS[i]!;
    if (r < 0) return STARS[i]!;
  }
  return STARS[0];
}

const fieldTones: readonly Colour[] = Array.from(
  { length: FIELD_STEPS },
  (_, k) =>
    mix(unit(SKY_TOP), unit(SKY_BOTTOM), k / (FIELD_STEPS - 1)).map(
      (v) => Math.round(v * 255) / 255,
    ) as unknown as Colour,
);
const fieldTone = (y: number) =>
  fieldTones[Math.min(FIELD_STEPS - 1, Math.floor((y / SKY.height) * FIELD_STEPS))]!;

// A flat shape: `colour` added at `alpha` inside `inside`, within `window` (logical px).
interface Shape {
  readonly window: readonly [number, number, number, number];
  readonly inside: (x: number, y: number) => boolean;
  readonly colour: Colour;
  readonly alpha: number;
}

function shape(
  window: readonly [number, number, number, number],
  inside: (x: number, y: number) => boolean,
  colour: string,
  alpha: number,
): Shape {
  return { window, inside, colour: unit(colour), alpha };
}
const around = (cx: number, cy: number, r: number) => [cx - r, cy - r, cx + r, cy + r] as const;

// A small tilted two-armed spiral: each arm a chain of discs thinning outward, round a core.
function spiral(cx: number, cy: number, size: number, tilt: number, rot: number): Shape[] {
  const beads: { x: number; y: number; r: number }[] = [];
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < 48; i++) {
      const t = i / 47;
      const th = arm * Math.PI + t * 3.4;
      const r = size * (0.12 + 0.88 * t);
      const [u, w] = [r * Math.cos(th), r * Math.sin(th) * tilt];
      beads.push({
        x: cx + u * Math.cos(rot) - w * Math.sin(rot),
        y: cy + u * Math.sin(rot) + w * Math.cos(rot),
        r: size * (0.13 - 0.08 * t),
      });
    }
  }
  const arms = (x: number, y: number) =>
    beads.some((b) => (x - b.x) ** 2 + (y - b.y) ** 2 <= b.r * b.r);
  return [
    shape(around(cx, cy, size * 1.2), arms, MARKER.andromeda!, 0.42),
    shape(
      around(cx, cy, size * 0.3),
      ellipse(cx, cy, size * 0.24, size * 0.24 * tilt + 1, rot),
      "#dcc3f2",
      0.62,
    ),
  ];
}

function phenomena(): Shape[] {
  const shapes: Shape[] = [];
  // Phantom's violet nebula in its marker hue with a Whirlpool teal knot, over the arc's left
  // end: noise-edged flat clouds in two steps.
  const cloud = valueNoise(8, SKY.width, SKY.height, 26);
  const [nx, ny] = P(48, 46);
  const nebula = (x: number, y: number) => {
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    const [dx, dy] = [x - nx, y - ny];
    const d = ((dx * c + dy * s) / 42) ** 2 + ((-dx * s + dy * c) / 26) ** 2;
    return Math.exp(-0.5 * d) * (0.35 + 0.65 * cloud(x, y));
  };
  // The inner step follows the cloud less, a rounder brighter heart.
  const core = (x: number, y: number) =>
    nebula(x, y) * 0.5 + Math.exp(-0.5 * (((x - nx) / 30) ** 2 + ((y - ny) / 20) ** 2)) * 0.5;
  shapes.push(shape(around(nx, ny, 110), (x, y) => nebula(x, y) > 0.3, MARKER.phantom!, 0.14));
  shapes.push(shape(around(nx, ny, 110), (x, y) => core(x, y) > 0.62, MARKER.phantom!, 0.12));
  const [kx, ky] = P(68, 62);
  const knot = (x: number, y: number) => {
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    const [dx, dy] = [x - kx, y - ky];
    const d = ((dx * c + dy * s) / 20) ** 2 + ((-dx * s + dy * c) / 14) ** 2;
    return Math.exp(-0.5 * d) * cloud(x + 47, y + 29);
  };
  shapes.push(shape(around(kx, ky, 50), (x, y) => knot(x, y) > 0.4, MARKER.whirlpool!, 0.14));
  // Andromeda's blue: a tilted spiral under the arc, left of its middle.
  shapes.push(...spiral(...P(290, 126), 26, 0.38, -0.25));
  // Cartwheel's coral: a ring galaxy with a cream nucleus, under the arc, right of its middle.
  const [rx, ry] = P(452, 120);
  const outer = ellipse(rx, ry, 15, 6.6, 0.15);
  const hole = ellipse(rx, ry, 10, 4.2, 0.15);
  shapes.push(
    shape(around(rx, ry, 18), (x, y) => outer(x, y) && !hole(x, y), MARKER.cartwheel!, 0.5),
  );
  shapes.push(shape(around(rx, ry, 4), ellipse(rx, ry, 2.6, 1.9), "#ead4aa", 0.7));
  // Needle's silver: an edge-on galaxy under the arc, left of Andromeda.
  const [ex, ey] = P(200, 148);
  shapes.push(shape(around(ex, ey, 34), ellipse(ex, ey, 31, 2.4, -0.21), MARKER.needle!, 0.36));
  shapes.push(shape(around(ex, ey, 7), ellipse(ex, ey, 5.5, 3, -0.21), "#ead4aa", 0.5));
  // Whirlpool's teal: a planetary nebula ring with a shimmer core, under Andromeda.
  const [px, py] = P(600, 196);
  shapes.push(
    shape(
      around(px, py, 9),
      (x, y) =>
        (x - px) ** 2 + (y - py) ** 2 <= 7.5 ** 2 && (x - px) ** 2 + (y - py) ** 2 > 4.5 ** 2,
      MARKER.whirlpool!,
      0.55,
    ),
  );
  shapes.push(
    shape(around(px, py, 2), (x, y) => (x - px) ** 2 + (y - py) ** 2 <= 1.6 ** 2, "#8fe0f2", 0.9),
  );
  // A comet between Whirlpool and Needle, its tail rising to the right in two flat steps.
  const [hx, hy] = P(470, 30);
  const tail = (length: number, base: number, spread: number) => (x: number, y: number) => {
    const t = (x - hx) / length;
    if (t < 0 || t > 1) return false;
    const half = (base + spread * t) * Math.min(1, (1 - t) * 5);
    return Math.abs(y - (hy - (x - hx) * 0.25)) <= half;
  };
  shapes.push(shape([hx, hy - 20, hx + 52, hy + 6], tail(52, 1.1, 2.6), "#8fe0f2", 0.22));
  shapes.push(shape([hx, hy - 12, hx + 30, hy + 4], tail(30, 0.7, 0.9), "#8fe0f2", 0.3));
  shapes.push(
    shape(around(hx, hy, 2), (x, y) => (x - hx) ** 2 + (y - hy) ** 2 <= 1.6 ** 2, "#dcc3f2", 0.9),
  );
  return shapes;
}

// A standard normal deviate (Box-Muller) from the seeded generator.
function normal(random: Random) {
  const u = 1 - random.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random.random());
}

// The legs: the arc between consecutive markers.
function legPoints(): (readonly [number, number])[] {
  return Array.from({ length: 1201 }, (_, k) => onArc(-SPAN + (k * 2 * SPAN) / 1200));
}

// The guard's footprint on the sky's pixels: 1 inside a chart mark's keep-out, else 0.
function footprint(width: number, height: number, density: number, pad = 0): Uint8Array {
  const mask = new Uint8Array(width * height);
  const fill = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    inside: (x: number, y: number) => boolean,
  ) => {
    for (
      let py = Math.max(0, Math.floor(y0 * density));
      py < Math.min(height, Math.ceil(y1 * density));
      py++
    ) {
      for (
        let px = Math.max(0, Math.floor(x0 * density));
        px < Math.min(width, Math.ceil(x1 * density));
        px++
      ) {
        if (inside((px + 0.5) / density, (py + 0.5) / density)) mask[py * width + px] = 1;
      }
    }
  };
  const disc = (cx: number, cy: number, r: number) =>
    fill(cx - r, cy - r, cx + r, cy + r, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
  // A stadium: the label pill's keep-out with round ends.
  const stadium = (x0: number, y0: number, x1: number, y1: number) => {
    const r = (y1 - y0) / 2;
    const cy = (y0 + y1) / 2;
    fill(x0, y0, x1, y1, (x, y) => {
      const dx = Math.max(0, x0 + r - x, x - (x1 - r));
      return dx * dx + (y - cy) ** 2 <= r * r;
    });
  };
  const { label, corner } = GUARD;
  for (const [mx, my] of CENTRES.map(([cx, cy]) => P(cx, cy))) {
    disc(mx, my, GUARD.marker + pad);
    stadium(
      mx - label.halfWidth - pad,
      my + label.top - pad,
      mx + label.halfWidth + pad,
      my + label.bottom + pad,
    );
  }
  fill(P(corner.x0, 0)[0] - pad, corner.y0, SKY.width, corner.y1 + pad, () => true);
  for (const [x, y] of legPoints()) disc(...P(x, y), GUARD.leg + pad);
  return mask;
}

// Crisp stars on the logical pixel grid: a dim star is one logical px, a bright one a cross
// with half-strength arms, a third of them with a second, fainter step. None lies within
// GUARD.stars of the footprint.
function stars(sky: Pixels) {
  const d = SKY.density;
  const keepOut = footprint(SKY.width, SKY.height, 1, GUARD.stars);
  const cell = (cx: number, cy: number, colour: Colour, alpha: number) => {
    if (cx < 0 || cy < 0 || cx >= SKY.width || cy >= SKY.height) return;
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < d; i++) {
        const p = (cy * d + j) * sky.width + cx * d + i;
        sky.set(p, add(sky.get(p), colour, alpha));
      }
    }
  };
  const star = (x: number, y: number, colour: Colour, a: number, arms: number) => {
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    for (let j = -arms; j <= arms; j++) {
      for (let i = -arms; i <= arms; i++) {
        const [ix, iy] = [cx + i, cy + j];
        if (ix >= 0 && iy >= 0 && ix < SKY.width && iy < SKY.height && keepOut[iy * SKY.width + ix])
          return;
      }
    }
    cell(cx, cy, colour, a);
    for (let k = 1; k <= arms; k++) {
      const step = k === 1 ? 0.45 : 0.2;
      for (const [i, j] of [
        [k, 0],
        [-k, 0],
        [0, k],
        [0, -k],
      ] as const)
        cell(cx + i, cy + j, colour, a * step);
    }
  };
  const random = new Random(11);
  for (let i = 0; i < 1210; i++) {
    const bright = i >= 1100;
    const x = random.uniform(0, SKY.width);
    const y = random.uniform(0, SKY.height);
    const colour = unit(weighted(random));
    const a = bright ? random.uniform(0.55, 0.95) : random.uniform(0.12, 0.45);
    random.uniform(0, 1); // the retired glow size, so each star keeps its place
    const spikes = bright && random.random() < 0.35;
    star(x, y, colour, a, bright ? (spikes ? 2 : 1) : 0);
  }
  // A star cluster under Phantom, for taller views.
  const cluster = new Random(4);
  for (let i = 0; i < 26; i++) {
    const [x, y] = P(128 + 9 * normal(cluster), 196 + 6 * normal(cluster));
    star(x, y, unit("#dcc3f2"), cluster.uniform(0.4, 0.9), 0);
  }
}

// The sky before the guard, at 2 by 2 samples per pixel for its shapes' edges.
function unguardedSky(): Pixels {
  const d = SKY.density;
  const sky = new Pixels(SKY.width * d, SKY.height * d);
  // The Milky Way: a lavender band from the upper left in flat steps, with a dark dust lane.
  const coarse = valueNoise(3, SKY.width, SKY.height, 30);
  const fine = valueNoise(6, SKY.width, SKY.height, 18);
  const band = (x: number, y: number) => 0.78 * coarse(x, y) + 0.22 * fine(x, y);
  const line = (x: number) => 0.34 * (x - SKY.offset) + 40;
  const milky = unit(MILKY_WAY);
  const dust = unit(SKY_TOP);
  const shapes = phenomena();
  const sample = (x: number, y: number): Colour => {
    let c = fieldTone(y);
    const dy = (y - line(x)) / 42;
    if (dy * dy < 16) {
      const n = band(x, y);
      const density = Math.exp(-0.5 * dy * dy) * (0.1 + 0.18 * n);
      const step = BAND.findLast(({ above }) => density > above);
      if (step) c = add(c, milky, step.alpha);
      if (Math.exp(-0.5 * ((y - line(x) - 6) / 7) ** 2) * n > 0.36) c = mix(c, dust, 0.55);
    }
    for (const s of shapes) {
      const [x0, y0, x1, y1] = s.window;
      if (x >= x0 && x < x1 && y >= y0 && y < y1 && s.inside(x, y)) c = add(c, s.colour, s.alpha);
    }
    return c;
  };
  const offsets = [0.25, 0.75];
  for (let py = 0; py < sky.height; py++) {
    for (let px = 0; px < sky.width; px++) {
      const sum = [0, 0, 0];
      for (const oy of offsets) {
        for (const ox of offsets) {
          const c = sample((px + ox) / d, (py + oy) / d);
          for (let k = 0; k < 3; k++) sum[k]! += c[k]!;
        }
      }
      sky.set(py * sky.width + px, sum.map((v) => v / 4) as unknown as Colour);
    }
  }
  stars(sky);
  return sky;
}

// Holds the sky's luminance at `target` (at most GUARD.cap) inside the footprint grown by
// GUARD.pad, with a hard edge, then fails if any footprint pixel is still above the cap.
function guard(sky: Pixels, target: number) {
  const { width, height } = sky;
  const mask = footprint(width, height, SKY.density);
  const held = footprint(width, height, SKY.density, GUARD.pad);
  for (let i = 0; i < width * height; i++) {
    if (!held[i]) continue;
    const [r, g, b] = sky.get(i);
    const L = luminance(r, g, b);
    if (L <= target) continue;
    sky.set(i, [r, g, b].map((v) => srgb(linear(v) * (target / L))) as unknown as Colour);
  }
  for (let i = 0; i < width * height; i++) {
    if (!mask[i]) continue;
    const L = luminance(...sky.get(i));
    // The byte rounding of a capped pixel stays within 2% of the cap.
    if (L > GUARD.cap * 1.02) {
      throw new Error(
        `route-sky: luminance ${L.toFixed(4)} behind a chart mark at ${i % width},${Math.floor(i / width)}`,
      );
    }
  }
}

// The sky guarded at `target`.
function guardedSky(unguarded: Pixels, target: number): RgbaImage {
  const sky = new Pixels(unguarded.width, unguarded.height);
  sky.data.set(unguarded.data);
  guard(sky, target);
  return sky.toImage();
}

// Footprint pixels of a decoded sky above the cap's 2% allowance, at native size and in the 2x2
// boxes that touch the footprint (display size).
function decodedGuardFailures({ data, width, height }: RgbaImage, mask: Uint8Array) {
  const at = (i: number) =>
    luminance(data[i * 4]! / 255, data[i * 4 + 1]! / 255, data[i * 4 + 2]! / 255);
  const limit = GUARD.cap * 1.02;
  let native = 0;
  let display = 0;
  for (let i = 0; i < width * height; i++) if (mask[i] && at(i) > limit) native++;
  for (let y = 0; y + 1 < height; y += 2) {
    for (let x = 0; x + 1 < width; x += 2) {
      const box = [y * width + x, y * width + x + 1, (y + 1) * width + x, (y + 1) * width + x + 1];
      if (!box.some((i) => mask[i])) continue;
      if (box.reduce((sum, i) => sum + at(i), 0) / 4 > limit) display++;
    }
  }
  return { native, display };
}

const SKY_WEBP = { quality: 90, method: 6, alphaQuality: 100, exact: false } as const;

// The opaque sky as lossy WebP at quality 90, guarded at the first pre-encode target from
// GUARD.cap down to GUARD.floor (0.001 steps) whose decoded footprint holds the cap.
export async function routeSkyWebp(): Promise<{
  image: RgbaImage;
  bytes: Uint8Array;
  target: number;
}> {
  const unguarded = unguardedSky();
  const mask = footprint(unguarded.width, unguarded.height, SKY.density);
  for (let step = Math.round(GUARD.cap * 1000); step >= Math.round(GUARD.floor * 1000); step--) {
    const target = step / 1000;
    const image = guardedSky(unguarded, target);
    const bytes = await encodeLossyWebp(SKY_WEBP, image);
    const failures = decodedGuardFailures(await decodeWebp(bytes), mask);
    if (failures.native === 0 && failures.display === 0) return { image, bytes, target };
  }
  throw new Error(`route-sky: no guard target down to ${GUARD.floor} holds the decoded cap`);
}

/* The ground */

// Pixel art on the logical grid (2 by 2 image px each), the figures' pixel size.
const AFTERGLOW = "#d68b72"; // space palette obstacle coral
const RIM = "#f0bd68"; // space palette weapon amber
const GRASS = { far: "#3d5638", mid: "#334832", near: "#293a2c", tip: "#86a65e" } as const;
// The grass's depth steps: the far tone down to `mid`, then the mid tone down to `near`, each
// boundary on a long, low wave.
const DEPTH = {
  mid: (x: number) => 98 + 2 * Math.sin(x / 71 + 0.4),
  near: (x: number) => 108 + 2 * Math.sin(x / 53 + 2.1),
} as const;
// The afterglow's alpha steps over the sky.
const GLOW_STEP = 0.07;
// The rim's strength by the sunset weight: the first step whose `above` it passes.
const RIM_STEPS = [
  { above: 0.6, lit: 0.9 },
  { above: 0.25, lit: 0.68 },
  { above: -1, lit: 0.45 },
] as const;

export function routeGround(): RgbaImage {
  const d = GROUND.density;
  const ground = new Pixels(GROUND.width * d, GROUND.height * d);
  const random = new Random(9);
  const tufts = Array.from({ length: Math.round(GROUND.width / 5) }, () => ({
    x: random.uniform(-10, GROUND.width + 10),
    height: random.uniform(2, 6),
  }));
  // The sunset sits left of the play view, where the warm light comes from.
  const sun = (x: number) => Math.exp(-0.5 * ((x - (SKY.offset - 40)) / 260) ** 2);
  const edge = (x: number) => GROUND.grass + 3 * Math.sin(x / 47) + 2 * Math.sin(x / 13 + 1.3);
  const tuft = (x: number) =>
    tufts.reduce((top, t) => Math.max(top, t.height * (1 - Math.abs(x - t.x) / 1.6)), 0);
  const glow = unit(AFTERGLOW);
  const rimmed = mix(unit(GRASS.tip), unit(RIM), 0.5);
  const far = unit(GRASS.far);
  for (let x = 0; x < GROUND.width; x++) {
    const centre = x + 0.5;
    const s = sun(centre);
    const top = Math.round(edge(centre) - Math.max(0, tuft(centre)));
    const lit = RIM_STEPS.find(({ above }) => s > above)!.lit;
    const [mid, near] = [Math.round(DEPTH.mid(centre)), Math.round(DEPTH.near(centre))];
    for (let y = 0; y < GROUND.height; y++) {
      let colour: Colour;
      let alpha = 1;
      if (y < top) {
        // The afterglow over the sky: coral in flat steps, rising to the grass line, strongest
        // at the left.
        const t = (y + 0.5) / GROUND.grass;
        const a = Math.min(1, t) ** 2 * 0.28 * (0.35 + 0.65 * s);
        alpha = Math.round(a / GLOW_STEP) * GLOW_STEP;
        colour = glow;
      } else if (y === top) {
        colour = mix(far, rimmed, lit);
      } else {
        colour = unit(y < mid ? GRASS.far : y < near ? GRASS.mid : GRASS.near);
      }
      for (let j = 0; j < d; j++) {
        for (let i = 0; i < d; i++)
          ground.set((y * d + j) * ground.width + x * d + i, colour, alpha);
      }
    }
  }
  return ground.toImage();
}

const entry = (
  id: string,
  extension: "png" | "webp",
  image: RgbaImage,
  density: number,
  pivot: { x: number; y: number },
) => ({
  id,
  path: `/art/${id}.${extension}`,
  width: image.width,
  height: image.height,
  displayWidth: image.width / density,
  displayHeight: image.height / density,
  facing: "front",
  pivot,
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const { image: sky, bytes, target } = await routeSkyWebp();
  const ground = routeGround();
  writeFileSync(`${art}route-sky.webp`, bytes);
  console.log(`route-sky: guard target ${target}, ${bytes.length} bytes`);
  writePng(`${art}route-ground.png`, ground);
  placeEntries("core", "route-", [
    entry("route-sky", "webp", sky, SKY.density, { x: 0.5, y: 0 }),
    {
      ...entry("route-ground", "png", ground, GROUND.density, { x: 0.5, y: 1 }),
      overlays: ["story-ada-skywatch", "story-penny-sitting"],
    },
  ]);
}
