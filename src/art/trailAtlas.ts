import type { TrailArt } from "./trailArt.ts";

// A trail's one texture. The mesh takes every colour and opacity from its texture coordinates, so
// the bands, spores and seeds of a view draw as one object: a strip of rising opacity for each
// colour of band, and each seed and spore tone at every step of its fade.

/** Steps of a seed's or spore's fade, the last in full. */
export const FADE_LEVELS = 8;
/** What a seed's shape may reach from its origin, per px of size. */
export const SEED_REACH = { x: 2.6, y: 1.4 } as const;
/** Clear logical px round a seed or spore, so its edge fades inside its cell. */
export const MARK_EDGE = 1;

const RAMP = { height: 4, width: 128 } as const;

/** A row of cells `width` by `height` texels, each sprite at its cell's centre. */
interface Cells {
  readonly height: number;
  /** The largest mark's size in logical px; smaller ones draw it scaled down. */
  readonly size: number;
  readonly top: number;
  readonly width: number;
}

export interface TrailAtlas {
  /** The bands' colours, in strips `RAMP.height` texels high from the top. */
  readonly colors: readonly string[];
  readonly height: number;
  readonly scale: number;
  readonly seeds: Cells;
  readonly spores: Cells;
  readonly width: number;
}

const largest = (...sizes: readonly Float32Array[]): number =>
  sizes.reduce((most, column) => column.reduce((a, b) => Math.max(a, b), most), 1);

/** The atlas's layout at `scale` texels a logical px. */
export function trailAtlas(art: TrailArt, scale: number): TrailAtlas {
  const colors = [...new Set([...art.tile.bands, ...art.patch.bands].map(({ color }) => color))];
  const cell = (reach: number) => 2 * Math.ceil((reach + MARK_EDGE) * scale);
  const seed = largest(art.tile.seeds.size, art.patch.seeds.size);
  const spore = largest(art.tile.spores.size, art.patch.spores.size);
  const seeds = {
    height: cell(seed * SEED_REACH.y),
    size: seed,
    top: colors.length * RAMP.height,
    width: cell(seed * SEED_REACH.x),
  };
  const spores = {
    height: cell(spore),
    size: spore,
    top: seeds.top + art.tones.seeds.length * seeds.height,
    width: cell(spore),
  };
  return {
    colors,
    height: spores.top + art.tones.spores.length * spores.height,
    scale,
    seeds,
    spores,
    width: Math.max(RAMP.width, FADE_LEVELS * Math.max(seeds.width, spores.width)),
  };
}

/** The texture coordinates of a band's colour at `alpha`; `v` runs up, as WebGL reads it. */
export function rampPoint(atlas: TrailAtlas, color: string, alpha: number): [number, number] {
  const row = (atlas.colors.indexOf(color) + 0.5) * RAMP.height;
  return [(0.5 + alpha * (RAMP.width - 1)) / atlas.width, 1 - row / atlas.height];
}

/** Paints the atlas into a canvas of its size. */
export function paintTrailAtlas(
  art: TrailArt,
  atlas: TrailAtlas,
  context: CanvasRenderingContext2D,
): void {
  for (const [row, color] of atlas.colors.entries()) {
    context.fillStyle = color;
    for (let x = 0; x < RAMP.width; x++) {
      context.globalAlpha = x / (RAMP.width - 1);
      context.fillRect(x, row * RAMP.height, 1, RAMP.height);
    }
  }
  context.globalAlpha = 1;
  // The last cell of each row holds the whole sprite, which the fainter cells copy flattened, so
  // its overlapping parts never show through each other.
  const fade = (cells: Cells, row: number, paint: () => void) => {
    const { height, width } = cells;
    const top = cells.top + row * height;
    const last = (FADE_LEVELS - 1) * width;
    context.save();
    context.translate(last + width / 2, top + height / 2);
    context.scale(cells.size * atlas.scale, cells.size * atlas.scale);
    paint();
    context.restore();
    for (let level = 1; level < FADE_LEVELS; level++) {
      context.globalAlpha = level / FADE_LEVELS;
      const left = (level - 1) * width;
      context.drawImage(context.canvas, last, top, width, height, left, top, width, height);
    }
    context.globalAlpha = 1;
  };
  const { body, glint, glintWidth, shade } = art.seedShape;
  for (const [row, tone] of art.tones.seeds.entries()) {
    fade(atlas.seeds, row, () => {
      context.fillStyle = tone.body;
      context.fill(new Path2D(body));
      context.fillStyle = tone.shade;
      context.fill(new Path2D(shade));
      context.strokeStyle = tone.glint;
      context.lineWidth = glintWidth;
      context.stroke(new Path2D(glint));
    });
  }
  for (const [row, color] of art.tones.spores.entries()) {
    fade(atlas.spores, row, () => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(0, 0, 1, 0, 2 * Math.PI);
      context.fill();
    });
  }
}
