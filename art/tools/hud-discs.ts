// The Game Kit HUD disc faces (art/controls.md "HUD disc strips"): for Pause, Menu, Exit and each
// Use action, a rest SVG and a pressed strip of equal frames left to right, plus the disabled and
// refused faces each disc has, and public/art/ui/hud-discs.json indexing them. Keyboard focus is the
// Kit's focus ring, not a face.
// Usage: node art/tools/hud-discs.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { cssHex } from "@andornaut/game-kit/runtime/colour";
import type { ChromePixelLayer } from "@andornaut/game-kit/runtime/ui/vectorChrome";

import {
  TOUCH_CHROME_COLOURS,
  TOUCH_CHROME_FRAME,
  USE_PRESS_MS,
  USE_SYMBOLS,
  useDiscLayers,
  type UseDiscPose,
} from "../../src/ui/touchChrome.ts";
import type { UseAction } from "../../src/model/types.ts";
import { earthDiscLayers } from "./earth-disc.ts";
import { exitDisc } from "./exit-disc.ts";
import { json } from "./projection.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { readUiIcon } from "./ui-icon-sources.ts";

const ui = fileURLToPath(new URL("../../public/art/ui/", import.meta.url));
const directory = "hud-discs";
const namespace = "http://www.w3.org/2000/svg";
// Three places keep the Use disc's 24-segment arcs within 0.0005 frame px of the canvas drawing.
const DECIMALS = 3;

// The ui-pause sheet's timing: frame 0 rests, `press` plays frames 1 and 2 once and `held` loops
// frame 3 until release. Frame 1 is the press pose and frames 2 and 3 the held pose.
type Sheet = {
  frames: Record<string, { duration: number }>;
  meta: { frameTags: { from: number; name: string; to: number }[] };
};
const sheet = JSON.parse(readFileSync(`${ui}sprites/ui-pause.json`, "utf8")) as Sheet;
const durations = Object.values(sheet.frames).map(({ duration }) => duration);
const tag = (name: string) => {
  const found = sheet.meta.frameTags.find((entry) => entry.name === name);
  if (!found) throw new Error(`ui-pause.json has no ${name} tag`);
  return found;
};
const press = tag("press");
const held = tag("held");
if (press.from !== 1 || press.to !== 2 || held.from !== 3 || held.to !== 3) {
  throw new Error("ui-pause.json must press frames 1 and 2 and hold frame 3");
}
// The strip plays frames 1 to 3 and the Kit holds its last frame, so frame 3's loop period is the
// hold. The played frames share the Kit's single duration equally.
const frameMs = durations[press.from]!;
if (durations[press.to] !== frameMs) throw new Error("ui-pause.json press frames must be equal");
if (USE_PRESS_MS !== frameMs) throw new Error("The Use press frame must match ui-pause.json");
const STRIP_POSES = ["press", "held", "held"] as const;
const strip = { durationMs: frameMs * STRIP_POSES.length, frameMs, frames: STRIP_POSES.length };

type Pose = "disabled" | "held" | "press" | "refused" | "rest";
type Face = { readonly content: string; readonly height: number; readonly width: number };

// One pose SVG's size and inner markup; each pose is a single root with a 0 0 width height view.
function face(svg: string): Face {
  const match = svg.trim().match(/^<svg\s+([^>]+)>([\s\S]+)<\/svg>$/u);
  const attributes = new Map(
    [...(match?.[1] ?? "").matchAll(/([\w:-]+)="([^"]*)"/gu)].map(([, key, value]) => [key, value]),
  );
  const width = Number(attributes.get("width"));
  const height = Number(attributes.get("height"));
  if (!match || attributes.get("viewBox") !== `0 0 ${width} ${height}`) {
    throw new Error("A HUD disc pose must have a 0 0 width height view box");
  }
  return { content: match[2]!.trim(), height, width };
}

const points = (path: readonly { x: number; y: number }[]) =>
  path.map(({ x, y }) => `${x},${y}`).join(" ");

// A touch chrome layer as SVG, matching chromePixel's coverage: strokes and grown polygons
// take round caps and joins, rings are their band as a centred stroke.
function layerSvg(layer: ChromePixelLayer): string {
  const colour = cssHex(layer.colour);
  switch (layer.kind) {
    case "disc":
      return `<circle cx="${layer.centre.x}" cy="${layer.centre.y}" r="${layer.radius}" fill="${colour}"/>`;
    case "ring":
      return `<circle cx="${layer.centre.x}" cy="${layer.centre.y}" r="${(layer.inner + layer.outer) / 2}" fill="none" stroke="${colour}" stroke-width="${layer.outer - layer.inner}"/>`;
    case "stroke":
      return `<polyline points="${points(layer.path)}" fill="none" stroke="${colour}" stroke-width="${layer.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "polygon":
      return layer.grow > 0
        ? `<polygon points="${points(layer.points)}" fill="${colour}" stroke="${colour}" stroke-width="${2 * layer.grow}" stroke-linejoin="round"/>`
        : `<polygon points="${points(layer.points)}" fill="${colour}"/>`;
    case "rect":
      return `<rect x="${layer.rect.x}" y="${layer.rect.y}" width="${layer.rect.width}" height="${layer.rect.height}" fill="${colour}"/>`;
  }
}

function useFace(layers: readonly ChromePixelLayer[]): Face {
  const size = TOUCH_CHROME_FRAME;
  return { content: layers.map(layerSvg).join(""), height: size, width: size };
}

const root = (width: number, height: number, content: string) =>
  `<svg xmlns="${namespace}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${content}</svg>`;

// The pressed strip: each frame in its own clipped cell, left to right with no gaps.
function stripSvg(frames: readonly Face[]): string {
  const { height, width } = frames[0]!;
  const cells = frames.map((frame, index) => {
    if (frame.width !== width || frame.height !== height) {
      throw new Error("A pressed strip's frames must be the same size");
    }
    return `<svg x="${index * width}" y="0" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="hidden">${frame.content}</svg>`;
  });
  return root(width * frames.length, height, cells.join(""));
}

type Disc = {
  readonly faces: Partial<Record<Pose, Face>> & Pick<Record<Pose, Face>, "held" | "press" | "rest">;
  readonly opacity: number;
};

const chrome = (id: string, glyph: (svg: string) => string = (svg) => svg): Disc => {
  const pose = (suffix: string) => face(glyph(readUiIcon(`${id}${suffix}`)));
  return { faces: { held: pose("-held"), press: pose("-press"), rest: pose("") }, opacity: 1 };
};
const withDisabled = (disc: Disc, id: string): Disc => ({
  ...disc,
  faces: { ...disc.faces, disabled: face(readUiIcon(`${id}-disabled`)) },
});

const discs = new Map<string, Disc>([
  ["exit", chrome("pause", exitDisc)],
  ["menu", withDisabled(chrome("menu"), "menu")],
  ["pause", withDisabled(chrome("pause"), "pause")],
]);
// Every Use action, drawn by the Use disc's own layers. The canvas shows them at
// TOUCH_CHROME_ALPHA, so the faces stay opaque and the index carries the opacity.
const useDisc = (id: string, layers: (pose: UseDiscPose) => readonly ChromePixelLayer[]) => {
  const pose = (name: UseDiscPose) => useFace(layers(name));
  discs.set(`use-${id}`, {
    faces: {
      held: pose("held"),
      press: pose("press"),
      refused: pose("refused"),
      rest: pose("rest"),
    },
    opacity: 0.85,
  });
};
for (const action of Object.keys(USE_SYMBOLS) as UseAction[]) {
  useDisc(action, (pose) => useDiscLayers(TOUCH_CHROME_COLOURS, action, pose));
}
// Go home has no callout, so Art draws its symbol apart from the game's.
useDisc("home", earthDiscLayers);

const out = `${ui}${directory}/`;
mkdirSync(out, { recursive: true });
const url = (file: string) => `/art/ui/${directory}/${file}`;
const write = (file: string, svg: string) => {
  writeFileSync(`${out}${file}`, svgText(svg, DECIMALS));
  return url(file);
};

const index: Record<string, unknown> = {};
for (const [id, { faces, opacity }] of [...discs].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const single = (pose: Pose) => {
    const found = faces[pose];
    return found
      ? write(`${id}-${pose}.svg`, root(found.width, found.height, found.content))
      : null;
  };
  const { height, width } = faces.rest;
  index[id] = {
    rest: single("rest"),
    pressedStrip: write(
      `${id}-pressed-strip.svg`,
      stripSvg(STRIP_POSES.map((pose) => faces[pose])),
    ),
    frame: { width, height },
    frames: strip.frames,
    durationMs: strip.durationMs,
    frameMs: STRIP_POSES.map(() => strip.frameMs),
    disabled: single("disabled"),
    refused: single("refused"),
    opacity,
  };
}
writeFileSync(`${ui}hud-discs.json`, json({ version: 1, discs: index }));
