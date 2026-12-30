import {
  asRecord,
  isFiniteNumber,
  isFraction,
  isHexColour,
  isPositive,
} from "@andornaut/game-kit/runtime/json";

import {
  endQuads,
  type FeatureView,
  inView,
  listQuad,
  type QuadList,
  quadList,
  screenX,
  screenY,
  VERTEX,
} from "./featureMesh.ts";

// The dust round an ore field (art/cartwheel-props.md "Ore dust"): solid diamonds in one mesh, whose
// texture holds a cell of each colour. A frame repaints only the specks whose glint changed.

/** A speck's height to each side, for each px of its half width. */
const TALL = 1.3;
/** The side of a colour's cell in the texture, so that a speck samples inside its own. */
const CELL = 4;

interface Speck {
  readonly half: number;
  readonly phase: number;
  readonly tone: number;
  readonly x: number;
  readonly y: number;
}

export interface OreDustArt {
  /** Seconds the specks take to go once the field's last rock is destroyed. */
  readonly clearSeconds: number;
  readonly glint: { readonly lit: number; readonly seconds: number };
  /** World units from the field's centre that hold every speck. */
  readonly radius: number;
  readonly specks: readonly Speck[];
  /** Each tone's dim and lit colours. */
  readonly tones: readonly (readonly [string, string])[];
}

/** What a frame shows of a field's dust. */
export interface DustFrame extends FeatureView {
  /** Seconds since the field's last rock was destroyed, or -1 while it has one. */
  clearing: number;
  /** The flight clock, or null to keep every speck dim. */
  seconds: number | null;
}

export interface DustPart extends QuadList {
  /**
   * Lists the specks that `frame` shows and returns how many changed colour. Allocates nothing.
   */
  readonly fill: (frame: DustFrame) => number;
  /** Numbers of each vertex: x and y in screen px about the field's centre, then u and v. */
  readonly vertices: Float32Array;
}

/** The dust's data file, version 1, or undefined to draw none. */
export function readOreDust(value: unknown): OreDustArt | undefined {
  const root = asRecord(value);
  const glint = asRecord(root?.glint);
  if (
    root?.version !== 1 ||
    !isPositive(root.radius) ||
    !isPositive(root.clearSeconds) ||
    !isPositive(glint?.seconds) ||
    !isFraction(glint.lit) ||
    !Array.isArray(root.tones) ||
    !Array.isArray(root.specks)
  ) {
    return undefined;
  }
  const tones: [string, string][] = [];
  for (const tone of root.tones as unknown[]) {
    if (!Array.isArray(tone) || tone.length !== 2 || !tone.every(isHexColour)) {
      return undefined;
    }
    tones.push([tone[0]!, tone[1]!]);
  }
  const specks: Speck[] = [];
  for (const speck of root.specks as unknown[]) {
    if (!Array.isArray(speck) || speck.length !== 5 || !speck.every(isFiniteNumber)) {
      return undefined;
    }
    const [x, y, tone, half, phase] = speck as [number, number, number, number, number];
    if (tones[tone] === undefined || half <= 0 || !isFraction(phase)) {
      return undefined;
    }
    specks.push({ half, phase, tone, x, y });
  }
  return {
    clearSeconds: root.clearSeconds,
    glint: { lit: glint.lit, seconds: glint.seconds },
    radius: root.radius,
    specks,
    tones,
  };
}

/** The dust's texture: a cell of each tone, dim then lit. */
export function dustTexture({ tones }: Pick<OreDustArt, "tones">) {
  const colours = tones.flat();
  return {
    height: CELL,
    paint: (context: CanvasRenderingContext2D) => {
      for (const [index, colour] of colours.entries()) {
        context.fillStyle = colour;
        context.fillRect(index * CELL, 0, CELL, CELL);
      }
    },
    width: colours.length * CELL,
  };
}

/** Whether a speck is lit, `seconds` into the flight. */
const lit = ({ glint }: OreDustArt, { phase }: Speck, seconds: number | null): boolean =>
  seconds !== null && (seconds / glint.seconds + phase) % 1 < glint.lit;

/** One field's dust, turned with its rocks. */
export function dustPart(art: OreDustArt, turn: number): DustPart {
  const { clearSeconds, specks, tones } = art;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const colourAt = (tone: number, glints: boolean) =>
    (2 * tone + (glints ? 1 : 0) + 0.5) / (2 * tones.length);
  const vertices = new Float32Array(specks.length * 4 * VERTEX);
  for (const [index, { half, tone, x, y }] of specks.entries()) {
    const at = { x: x * cos - y * sin, y: x * sin + y * cos };
    const sx = screenX(at);
    const sy = screenY(at);
    const u = colourAt(tone, false);
    vertices.set(
      [
        [sx - half, sy, u, 0.5],
        [sx, sy - TALL * half, u, 0.5],
        [sx, sy + TALL * half, u, 0.5],
        [sx + half, sy, u, 0.5],
      ].flat(),
      index * 4 * VERTEX,
    );
  }
  const glinting = new Uint8Array(specks.length);
  const fill = (frame: DustFrame) => {
    let changed = 0;
    part.quads = 0;
    for (let index = 0; index < specks.length; index++) {
      const speck = specks[index]!;
      const from = index * 4 * VERTEX;
      if (
        frame.clearing >= speck.phase * clearSeconds ||
        !inView(
          vertices[from + 2 * VERTEX + 1]!,
          frame,
          vertices[from]!,
          vertices[from + 3 * VERTEX]!,
          vertices[from + VERTEX + 1]!,
        )
      ) {
        continue;
      }
      const glints = lit(art, speck, frame.seconds);
      if (glints !== (glinting[index] === 1)) {
        glinting[index] = glints ? 1 : 0;
        const u = colourAt(speck.tone, glints);
        for (let corner = 0; corner < 4; corner++) {
          vertices[from + corner * VERTEX + 2] = u;
        }
        changed++;
      }
      listQuad(index * 4, part);
    }
    endQuads(part);
    return changed;
  };
  const part: DustPart = { ...quadList(specks.length, specks.length * 4), fill, vertices };
  return part;
}
