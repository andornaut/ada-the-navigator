import {
  asRecord,
  hasFiniteFields,
  isFiniteNumber,
  isFraction,
  isHexColour,
  isNonEmptyString,
  isNonnegative,
  isPositive,
} from "@andornaut/game-kit/runtime/json";

// Art's data for a trail feature (art/feature-trails.md): one repeating tile of marks along an arm
// and one even patch for its lookalikes. trailMesh.ts turns it into geometry.

/** A band's half width along its length: [part of the length, part of `half`]. */
export type TrailProfile = readonly (readonly [number, number])[];

/** `s` is where the band starts along its arm, `d` its middle across it. */
export interface TrailBand {
  readonly color: string;
  readonly d: number;
  /** The density at which it appears. */
  readonly from: number;
  readonly half: number;
  readonly length: number;
  readonly s: number;
}

/** Seeds or spores as columns, in order of `s`, so a frame reads them without allocating. */
export interface TrailMarks {
  /** Each mark's turn from its arm's direction, as cosine and sine. */
  readonly cos: Float32Array;
  readonly d: Float32Array;
  readonly from: Float32Array;
  readonly s: Float32Array;
  readonly sin: Float32Array;
  /** Logical px: a seed's scale or a spore's radius. */
  readonly size: Float32Array;
  readonly tone: Uint8Array;
}

/** The marks of an arm's tile, or of a whole patch. */
export interface TrailTile {
  readonly bands: readonly TrailBand[];
  readonly length: number;
  readonly profile: TrailProfile;
  readonly seeds: TrailMarks;
  readonly spores: TrailMarks;
  readonly width: number;
}

export interface TrailSeedTone {
  readonly body: string;
  readonly glint: string;
  readonly shade: string;
}

export interface TrailArt {
  readonly density: { readonly place: number; readonly tip: number };
  /** How much density past its `from` a mark takes to show in full. */
  readonly fade: number;
  /** How far past the place a band may end. */
  readonly overrun: number;
  /** The lookalike: `s` and `d` from its centre, every mark in full. */
  readonly patch: TrailTile;
  readonly seedShape: {
    readonly body: string;
    readonly glint: string;
    readonly glintWidth: number;
    readonly shade: string;
  };
  /** World units a second towards the place, for seeds and spores. */
  readonly speed: number;
  readonly tile: TrailTile;
  readonly tones: {
    readonly seeds: readonly TrailSeedTone[];
    readonly spores: readonly string[];
  };
}

/** A mark that shows at every density. */
const ALWAYS = -1;

function readProfile(value: unknown): TrailProfile | undefined {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    !value.every(
      (point, index) =>
        Array.isArray(point) &&
        point.length === 2 &&
        point.every(isFraction) &&
        (index === 0 ? point[0] === 0 : point[0]! > (value[index - 1] as number[])[0]!),
    ) ||
    (value.at(-1) as number[])[0] !== 1
  ) {
    return undefined;
  }
  return value as [number, number][];
}

/** Bands in file order; a patch's hold their middle in `s` and no `from`. */
function readBands(patch: boolean, value: unknown): TrailBand[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  const bands: TrailBand[] = [];
  for (const entry of value) {
    if (
      !hasFiniteFields(["d", "half", "length", "s"], entry) ||
      !isPositive(entry.half) ||
      !isPositive(entry.length)
    ) {
      return undefined;
    }
    const { color, from } = entry as Record<string, unknown>;
    if (!isHexColour(color) || !(patch ? from === undefined : isFraction(from))) {
      return undefined;
    }
    bands.push({
      color,
      d: entry.d,
      from: patch ? ALWAYS : (from as number),
      half: entry.half,
      length: entry.length,
      s: patch ? entry.s - entry.length / 2 : entry.s,
    });
  }
  return bands;
}

/** Tuples `[s, d, from, tone, size, turn]`: a patch's have no `from`, spores no `turn`. */
function readMarks(
  patch: boolean,
  tones: number,
  turned: boolean,
  value: unknown,
): TrailMarks | undefined {
  const width = 4 + (patch ? 0 : 1) + (turned ? 1 : 0);
  if (!Array.isArray(value)) {
    return undefined;
  }
  const marks = value as number[][];
  const at = patch ? 2 : 3;
  if (
    !marks.every(
      (mark) =>
        Array.isArray(mark) &&
        mark.length === width &&
        mark.every(isFiniteNumber) &&
        (patch || isFraction(mark[2])) &&
        Number.isInteger(mark[at]) &&
        mark[at]! >= 0 &&
        mark[at]! < tones &&
        mark[at + 1]! > 0,
    )
  ) {
    return undefined;
  }
  const sorted = [...marks].sort((a, b) => a[0]! - b[0]!);
  const turn = (mark: number[]) => (turned ? (mark[at + 2]! * Math.PI) / 180 : 0);
  return {
    cos: Float32Array.from(sorted, (mark) => Math.cos(turn(mark))),
    d: Float32Array.from(sorted, (mark) => mark[1]!),
    from: Float32Array.from(sorted, (mark) => (patch ? ALWAYS : mark[2]!)),
    s: Float32Array.from(sorted, (mark) => mark[0]!),
    sin: Float32Array.from(sorted, (mark) => Math.sin(turn(mark))),
    size: Float32Array.from(sorted, (mark) => mark[at + 1]!),
    tone: Uint8Array.from(sorted, (mark) => mark[at]!),
  };
}

function readSeedTone(value: unknown): TrailSeedTone | undefined {
  const { body, glint, shade } = asRecord(value) ?? {};
  return isHexColour(body) && isHexColour(glint) && isHexColour(shade)
    ? { body, glint, shade }
    : undefined;
}

/** A trail's data file, version 1, or undefined to draw no trail. */
export function readTrailArt(value: unknown): TrailArt | undefined {
  const root = asRecord(value);
  const tile = asRecord(root?.tile);
  const density = asRecord(root?.density);
  const patch = asRecord(root?.patch);
  const shape = asRecord(root?.seedShape);
  const tones = asRecord(root?.tones);
  if (
    root?.version !== 1 ||
    !isPositive(tile?.length) ||
    !isPositive(tile.width) ||
    !isFraction(density?.tip) ||
    !isFraction(density.place) ||
    !isPositive(root.fade) ||
    !isNonnegative(root.overrun) ||
    !isNonnegative(root.speed) ||
    !isPositive(patch?.length) ||
    !isPositive(patch.width) ||
    !isNonEmptyString(shape?.body) ||
    !isNonEmptyString(shape.shade) ||
    !isNonEmptyString(shape.glint) ||
    !isPositive(shape.glintWidth) ||
    !Array.isArray(tones?.seeds) ||
    !Array.isArray(tones.spores) ||
    !tones.spores.every(isHexColour)
  ) {
    return undefined;
  }
  const seedTones = tones.seeds.map(readSeedTone);
  if (!seedTones.every((tone) => tone !== undefined)) {
    return undefined;
  }
  const readTile = (
    data: Record<string, unknown>,
    even: boolean,
    length: number,
    width: number,
  ): TrailTile | undefined => {
    const bands = readBands(even, data.bands);
    const profile = readProfile(data.profile);
    const seeds = readMarks(even, seedTones.length, true, data.seeds);
    const spores = readMarks(even, (tones.spores as string[]).length, false, data.spores);
    return bands && profile && seeds && spores
      ? { bands, length, profile, seeds, spores, width }
      : undefined;
  };
  const arm = readTile(root, false, tile.length, tile.width);
  const even = readTile(patch, true, patch.length, patch.width);
  if (!arm || !even) {
    return undefined;
  }
  return {
    density: { place: density.place, tip: density.tip },
    fade: root.fade,
    overrun: root.overrun,
    patch: even,
    seedShape: {
      body: shape.body,
      glint: shape.glint,
      glintWidth: shape.glintWidth,
      shade: shape.shade,
    },
    speed: root.speed,
    tile: arm,
    tones: { seeds: seedTones, spores: tones.spores },
  };
}
