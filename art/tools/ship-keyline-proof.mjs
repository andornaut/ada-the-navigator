// Review fixture for the 42 px flight ship. Set PLAYWRIGHT_MODULE to the cached Playwright module.
import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { opaqueBounds } from "@andornaut/game-kit/runtime/opaqueBounds";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { anchor, projectAt, json, rotate, SHIP_HEADINGS } from "./projection.ts";
import {
  drawnParts,
  forwardJetMouthGeometry,
  plumeOccluders,
  plumeRoot,
  shipVertices,
} from "./ship-model.ts";
import { plumeColor } from "./ship-plume.ts";
import { WARP_HEADING, WARP_POSES } from "./ship-poses.ts";
import { KEYLINE_ALPHA, keylineWidth, LIGHT_FIELD } from "../../src/art/lightField.ts";
import {
  engineJets,
  jetOccluderRegions,
  jetPlumes,
  jetsInFront,
  readEngineJets,
  travelJets,
} from "../../src/art/shipJets.ts";
import {
  readShipMaterialPalettes,
  readShipMaterials,
  ShipMaterialSources,
} from "../../src/art/shipMaterials.ts";

const tailEdge = process.argv.includes("--profile-tail-edge");
const tailFix = tailEdge || process.argv.includes("--profile-tail-restore");
const tailProof = resolve(".check-results/ship-keyline-profile-tail-restore");
const longer = tailFix || process.argv.includes("--longer-end-on");
const longerProof = resolve(".check-results/ship-keyline-longer-end-on");
const rounded = longer || process.argv.includes("--rounded-profile");
const roundedProof = resolve(".check-results/ship-keyline-rounded-profile");
const endOnExtra = 0.26;
const fixedCap = 0.1;
const spacing = rounded || process.argv.includes("--oriented-spacing");
const spacingProof = resolve(".check-results/ship-keyline-oriented-spacing");
const roundedOptions = [
  { label: "A", width: 4.55, aft: 0.3, curve: 0.53 },
  { label: "B", width: 4.3, aft: 0.6, curve: 0.78 },
];
const profileSeam = spacing || process.argv.includes("--profile-seam");
const seamProof = resolve(".check-results/ship-keyline-profile-seam");
const inset = profileSeam || process.argv.includes("--inset-jets");
const insetProof = resolve(".check-results/ship-keyline-inset-jets");
const relocated = inset || process.argv.includes("--outboard-roots");
const outboard = resolve(".check-results/ship-keyline-outboard-roots");
const alternate = relocated || process.argv.includes("--field-role-swap");
const revision = alternate || process.argv.includes("--rear-band");
const baseline = resolve(".check-results/ship-keyline");
const rearBand = resolve(".check-results/ship-keyline-rear-band");
const output = resolve(
  process.argv
    .slice(2)
    .find(
      (arg) =>
        ![
          "--rear-band",
          "--field-role-swap",
          "--outboard-roots",
          "--inset-jets",
          "--profile-seam",
          "--oriented-spacing",
          "--rounded-profile",
          "--longer-end-on",
          "--profile-tail-restore",
          "--profile-tail-edge",
        ].includes(arg),
    ) ??
    (tailEdge
      ? ".check-results/ship-keyline-profile-tail-edge"
      : tailFix
        ? tailProof
        : longer
          ? longerProof
          : rounded
            ? roundedProof
            : spacing
              ? spacingProof
              : profileSeam
                ? seamProof
                : inset
                  ? insetProof
                  : relocated
                    ? outboard
                    : alternate
                      ? ".check-results/ship-keyline-field-role-swap"
                      : revision
                        ? rearBand
                        : baseline),
);
const retained = alternate ? [baseline, rearBand] : [baseline];
if (relocated) retained.push(resolve(".check-results/ship-keyline-field-role-swap"));
if (inset) retained.push(outboard);
if (profileSeam) retained.push(insetProof);
if (spacing) retained.push(seamProof);
if (rounded) retained.push(spacingProof);
if (longer) retained.push(roundedProof);
if (tailFix) retained.push(longerProof);
if (tailEdge) retained.push(tailProof);
assert.ok(!revision || retained.every((dir) => output !== dir && !output.startsWith(dir + "/")));
const art = new URL("../../public/art/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, art), "utf8"));
const display = { displayWidth: 42, displayHeight: 42, pivot: { x: 0.5, y: 0.5 } };
const previousHeadings = [0, 8, 16, 24, 32, 40, 48, 56];
const previousFields = ["sunflower", "whirlpool", "andromeda", "cartwheel", "needle", "phantom"];
const headings = longer
  ? [40, 8, 24, 56]
  : profileSeam
    ? [24, 56, 40, 8]
    : inset
      ? [40, 8, 24]
      : relocated
        ? [8, 24, 40]
        : revision
          ? [24, 40]
          : previousHeadings;
const fields = inset ? ["sunflower"] : revision ? ["sunflower", "phantom"] : previousFields;
const fieldArt = read("galaxies.json");
const galaxies = fieldArt.galaxies;
const backgrounds = fields.map((id) => ({ id, color: galaxies[id].colors.background }));
const paintFile = read("ship-paint.json");
const materials = readShipMaterials(
  { warpHeading: WARP_HEADING, poses: WARP_POSES.map(({ id }) => id) },
  read("ship-materials.json"),
);
const palettes = readShipMaterialPalettes(
  paintFile.schemes.map(({ id }) => id),
  paintFile,
);
assert.ok(materials && palettes);
const sources = new ShipMaterialSources(materials, palettes);
const hulls = headings.map((heading) => sources.ship("classic", heading).url);
const ink = LIGHT_FIELD.ink;
const runtimeGrowth = keylineWidth(LIGHT_FIELD, "ship");
// Earlier comparisons match frozen half-pixel controls until both variants use quarter ink.
const growth = revision && !inset ? 0.5 : runtimeGrowth;
assert.equal(ink, 0x181425);
assert.equal(runtimeGrowth, 0.25);

function withoutHalo(shipJets) {
  return {
    ...shipJets,
    engineLevels: shipJets.engineLevels.map(({ level, layers }) => ({
      level,
      layers: layers.filter(({ name }) => name !== "halo"),
    })),
  };
}

const outboardRoot = [17.6, 20.2, 1.0];
const rootPosition = inset ? [15.65, 20.2, 1.0] : outboardRoot;
const insetWidth = 5.15;
const projectRoot = (heading, point) => anchor(SHIP_HEADINGS, 48, heading, point);
const relocatedMouth = (rootPosition, reach, heading, mouth, index) => {
  const sign = index === 0 ? -1 : 1;
  const root = [sign * rootPosition[0], rootPosition[1], rootPosition[2]];
  return {
    ...mouth,
    anchor: projectRoot(heading, root),
    occluders: plumeOccluders(
      48,
      { yaw: heading },
      root,
      { halfWidth: 4.2, length: 30 },
      mouth.half,
    ),
  };
};
function flightRoots(data, position) {
  const reach = {
    halfWidth: data.engineLevels[0].layers[0].width,
    length: data.length.base + data.length.scale,
  };
  return {
    ...data,
    headings: data.headings.map(({ index, mouths }) => ({
      index,
      mouths: headings.includes(index)
        ? mouths.map((mouth, i) => relocatedMouth(position, reach, index, mouth, i))
        : mouths,
    })),
  };
}

const rearSlots = ["engineOpening", "tailLeft", "tailRight"];

function darkerJets(shipJets, mix = 0.65) {
  return {
    ...shipJets,
    engineLevels: shipJets.engineLevels.map(({ level, layers }) => {
      const [halo, outer, core] = layers;
      assert.deepEqual(
        layers.map(({ name }) => name),
        ["halo", "outer", "core"],
      );
      return {
        level,
        layers: [
          {
            ...outer,
            colors: outer.colors.map((color, i) => plumeColor([color, halo.colors[i]], mix)),
          },
          { ...core, colors: outer.colors },
        ],
      };
    }),
  };
}

const seamOverlap = 0.28;
const blend = (a, b, t) => a + (b - a) * t;
const projectedWall = new Map();
const screenPoint = (point) => ({
  x: ((point[0] - 48) * display.displayWidth) / 96,
  y: ((point[1] - 48) * display.displayWidth) / 96,
});
const wingTip = (sign) => (sign < 0 ? shipVertices().tipL : shipVertices().tipR);

function adjustedJets(jets, heading) {
  const mouths = jets.headings[heading];
  const { x, y } = mouths[0].axis;
  const lateral = Math.abs(x) / Math.hypot(x, y);
  const blendWeight = lateral * lateral;
  const width = blend(5.45, 4.25, blendWeight);
  const position = [
    blend(13.6, rootPosition[0], blendWeight),
    blend(20.5, rootPosition[1], blendWeight),
    1,
  ];
  const reach = { halfWidth: width, length: jets.length.base + jets.length.scale };
  const headings = [...jets.headings];
  headings[heading] = mouths.map((mouth, index) => {
    const sign = index === 0 ? -1 : 1;
    const root = [sign * position[0], position[1], position[2]];
    const [x, y] = projectRoot(heading, root);
    return {
      ...mouth,
      anchor: { x, y },
      occluders: plumeOccluders(48, { yaw: heading }, root, reach, [
        mouth.half.x,
        mouth.half.y,
      ]).map((path) => path.map(([x, y]) => ({ x, y }))),
    };
  });
  return {
    ...jets,
    headings,
    layers: jets.layers.map((layer) => ({ ...layer, width: (layer.width * width) / insetWidth })),
  };
}

function profilePlumes(jets, heading, plumes, spaced, roundBase) {
  const { x, y } = jets.headings[heading][0].axis;
  const length = Math.hypot(x, y);
  const u = { x: x / length, y: y / length };
  const v = { x: -u.y, y: u.x };
  const lateral = Math.abs(u.x);
  const weight = easeProgress("smoothstep", (lateral - 0.55) / 0.45);
  if (weight < 0.000001) return { plumes };
  const dot = (p, d) => p.x * d.x + p.y * d.y;
  if (!projectedWall.has(heading)) {
    const scale = display.displayWidth / 96;
    projectedWall.set(
      heading,
      drawnParts(48, { yaw: heading }).map(({ outline }) =>
        outline.map(([x, y]) => {
          const point = { x: (x - 48) * scale, y: (y - 48) * scale };
          return { u: dot(point, u), v: dot(point, v) };
        }),
      ),
    );
  }
  const hull = projectedWall.get(heading);
  const boundary = (cross) => {
    let last = -Infinity;
    for (const outline of hull) {
      let a = outline.at(-1);
      for (const b of outline) {
        if (a.v <= cross !== b.v <= cross) {
          last = Math.max(last, blend(a.u, b.u, (cross - a.v) / (b.v - a.v)));
        }
        a = b;
      }
    }
    return last;
  };
  const rootMoves = [];
  const reshaped = plumes.map(({ points, ...plume }, index) => {
    const mouthIndex = Math.floor(index / jets.layers.length);
    const sign = mouthIndex ? 1 : -1;
    const depth = rotate(SHIP_HEADINGS, heading, [sign, 0, 0]);
    const inboard = depth[0] + depth[1] < 0 ? 2.2 : 0.6;
    const old = projectRoot(heading, [sign * rootPosition[0], rootPosition[1], rootPosition[2]]);
    const shifted = projectRoot(heading, [
      sign * (rootPosition[0] - inboard),
      rootPosition[1],
      rootPosition[2],
    ]);
    const scale = display.displayWidth / 96;
    const shift = {
      x: (shifted[0] - old[0]) * scale * weight,
      y: (shifted[1] - old[1]) * scale * weight,
    };
    if (spaced) {
      const tip = screenPoint(projectRoot(heading, wingTip(sign)));
      const transverse = Math.sign(dot(tip, v));
      const outer = plumes[mouthIndex * jets.layers.length].points;
      const extent = Math.max(...outer.map((p) => transverse * dot(p, v)));
      const inset = 1.25 + 0.25 * (Math.abs(v.x) + Math.abs(v.y));
      const need = Math.max(
        0,
        extent + transverse * dot(shift, v) - (transverse * dot(tip, v) - inset),
      );
      shift.x -= v.x * transverse * need * weight;
      shift.y -= v.y * transverse * need * weight;
    }
    const shiftedPoints = points.map((p) => ({ x: p.x + shift.x, y: p.y + shift.y }));
    const cap = (p) => {
      const end = boundary(dot(p, v));
      if (!Number.isFinite(end)) return p;
      const travel = (end - (spaced ? 0.18 : seamOverlap) - dot(p, u)) * weight;
      return { x: p.x + travel * u.x, y: p.y + travel * u.y };
    };
    const first = shiftedPoints[0];
    const last = shiftedPoints.at(-1);
    if (roundBase) {
      const midpoint = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
      const centreV = dot(midpoint, v);
      const rear = boundary(centreV);
      const rootU = rear - 0.32;
      const point = (axial, transverse) => ({
        x: u.x * axial + v.x * transverse,
        y: u.y * axial + v.y * transverse,
      });
      const cap = Array.from({ length: 17 }, (_, i) =>
        point(
          rootU + roundBase.curve * (1 - Math.sqrt(1 - ((i - 8) / 8) ** 2)),
          blend(dot(last, v), dot(first, v), i / 16),
        ),
      );
      const body = shiftedPoints
        .slice(1, -1)
        .map((p) =>
          point(Math.max(rootU + roundBase.curve + 0.06, dot(p, u) + roundBase.aft), dot(p, v)),
        );
      if (index % jets.layers.length === 0) {
        rootMoves.push({
          sign,
          shift,
          cap,
          midpoint: point(rootU, centreV),
          axis: u,
          rear,
          endpointGapLogical: [cap[0], cap.at(-1)].map((p) => {
            const edge = boundary(dot(p, v));
            return Number.isFinite(edge) ? dot(p, u) - edge : null;
          }),
        });
      }
      return { ...plume, points: [cap.at(-1), ...body, ...cap.slice(0, -1)] };
    }
    const n = Math.ceil(Math.hypot(first.x - last.x, first.y - last.y) * 8);
    const face = Array.from({ length: n + 1 }, (_, i) =>
      cap({
        x: blend(last.x, first.x, i / n),
        y: blend(last.y, first.y, i / n),
      }),
    );
    if (index % jets.layers.length === 0) rootMoves.push({ sign, shift, cap: face });
    return { ...plume, points: [face.at(-1), ...shiftedPoints.slice(1, -1), ...face.slice(0, -1)] };
  });
  return {
    plumes: reshaped,
    rootMoves,
    ...(roundBase ? { tailBehind: true } : { restoreProfile: weight }),
  };
}

function extendEndOn(jets, heading, plumes) {
  const { x, y } = jets.headings[heading][0].axis;
  const scale = Math.hypot(x, y);
  const axis = { x: x / scale, y: y / scale };
  const extra = endOnExtra * axis.y ** 4;
  const at = (point) => point.x * axis.x + point.y * axis.y;
  const stretched =
    extra === 0
      ? plumes
      : plumes.map((plume) => {
          const points = plume.points;
          const start = at(points[0]);
          const span = Math.max(...points.map(at)) - start;
          return {
            ...plume,
            points: points.map((point) => {
              const pastCap = (at(point) - start) / span - fixedCap;
              if (pastCap <= 0) return point;
              const drift = (span * extra * pastCap) / (1 - fixedCap);
              return { x: point.x + axis.x * drift, y: point.y + axis.y * drift };
            }),
          };
        });
  return { plumes: stretched, axis, extra };
}

function sample(
  jets,
  heading,
  speed,
  restoreRear,
  edgeGrowth,
  alignProfile,
  spaced,
  roundBase,
  stretch,
) {
  if (spaced) jets = adjustedJets(jets, heading);
  if (roundBase)
    jets = {
      ...jets,
      layers: jets.layers.map((layer) => ({
        ...layer,
        width: (layer.width * roundBase.width) / insetWidth,
      })),
    };
  const paths = (slots) =>
    materials.headings
      .get(heading)
      .filter(({ slot }) => slots.includes(slot))
      .map(({ path }) => materials.paths[path])
      .filter(Boolean);
  const rear = paths(rearSlots);
  const basePlumes = jetPlumes(jets, display, heading, speed).map(({ alpha, color, points }) => ({
    alpha,
    color,
    points,
  }));
  const extension = stretch === undefined ? null : extendEndOn(jets, heading, basePlumes);
  const plumes = stretch ? extension.plumes : basePlumes;
  const posed = alignProfile ? profilePlumes(jets, heading, plumes, spaced, roundBase) : { plumes };
  if (extension) {
    posed.reachAxis = extension.axis;
    posed.extraLength = stretch ? extension.extra : 0;
  }
  let insetProbes;
  if (spaced) {
    const { x, y } = jets.headings[heading][0].axis;
    const length = Math.hypot(x, y);
    const lateral = { x: -y / length, y: x / length };
    const dot = (p) => p.x * lateral.x + p.y * lateral.y;
    insetProbes = [-1, 1].map((sign, index) => {
      const tip = dot(screenPoint(projectRoot(heading, wingTip(sign))));
      const outward = Math.sign(tip);
      const { points } = posed.plumes[index * jets.layers.length];
      const face = posed.rootMoves?.[index].cap ?? [points[0], points.at(-1)];
      const ink = edgeGrowth * (Math.abs(lateral.x) + Math.abs(lateral.y));
      const inset = (path) => Math.abs(tip) - Math.max(...path.map((p) => outward * dot(p))) - ink;
      const shoulderInsetLogical = inset(points);
      const rootInsetLogical = inset(face);
      if (Math.abs(x * y) < 0.000001 && Math.min(rootInsetLogical, shoulderInsetLogical) < 0.95)
        throw Error("Forward plume protrudes at the wing tip");
      return { lateral, outward, tip: Math.abs(tip), ink, rootInsetLogical, shoulderInsetLogical };
    });
    const [xWorld, yWorld] = rotate(SHIP_HEADINGS, heading, [0, 1, 0]);
    const endOn = Math.min(1, Math.abs(xWorld + yWorld) / Math.SQRT2);
    const restore = Math.max(posed.restoreProfile ?? 0, endOn ** 4);
    if (restore > 0) posed.restoreProfile = Math.abs(restore - 1) < 1e-9 ? 1 : restore;
  }
  return {
    front: jetsInFront(jets, heading),
    mask: jetOccluderRegions(jets, display, heading),
    ...posed,
    ...(insetProbes ? { insetProbes } : {}),
    ...(profileSeam
      ? { wing: paths(["top", "topTurned", "accent", "accentTurned", "accentLeft", "accentRight"]) }
      : {}),
    ...(revision ? { rear, restoreRear } : {}),
    ...(inset ? { tail: paths(["tailLeft", "tailRight"]) } : {}),
    ...(edgeGrowth === undefined ? {} : { edgeGrowth }),
  };
}

const ramps = (levels) =>
  levels.map(({ level, layers }) => ({
    level,
    ...Object.fromEntries(
      layers.filter(({ name }) => name !== "halo").map(({ name, colors }) => [name, colors]),
    ),
  }));
await mkdir(output, { recursive: true });
const samples = {};
const comparison = revision
  ? {
      speeds: [0.6, 1],
      fieldRows: fields.map((id) => previousFields.indexOf(id)),
      headingColumns: headings.map((heading) => previousHeadings.indexOf(heading)),
      previous: {},
      alternate,
      relocated,
      inset,
      profileSeam,
      spacing,
      rounded,
      longer,
      tailFix,
      tailEdge,
    }
  : null;
let palettesForReview;
for (const [mode, file] of [
  ["forward", "ship-jets.json"],
  ["retro", "ship-retro-jets.json"],
]) {
  if (inset && mode !== "forward") continue;
  const fileData = read(file);
  const candidate = revision ? darkerJets(fileData) : withoutHalo(fileData);
  const previous = readEngineJets(fileData);
  const before = readEngineJets(withoutHalo(fileData));
  const next = readEngineJets(candidate);
  assert.ok(previous && before && next);
  assert.deepEqual(next.headings, previous.headings);
  assert.deepEqual(next.profile, previous.profile);
  assert.deepEqual(next.length, previous.length);
  for (const level of [1, 2, 3]) {
    const old = engineJets(before, level);
    const current = engineJets(next, level);
    assert.deepEqual(
      current.layers.map(({ name }) => name),
      ["outer", "core"],
    );
    for (const heading of current.headings.keys()) {
      for (const speed of [0.25, 0.6, 1]) {
        const geometry = (jets) =>
          jetPlumes(jets, display, heading, speed).map(({ color, ...plume }) =>
            revision ? plume : { ...plume, color },
          );
        assert.deepEqual(geometry(current), geometry(old));
      }
    }
  }
  if (alternate) {
    const selectedByField = backgrounds.map(({ id }) => {
      const light = galaxies[id].tint.light === true;
      const selected = light ? fieldArt.lightField.jets.shipLevels : fileData.engineLevels;
      const source = {
        ...fileData,
        engineLevels: selected.map(({ level, layers }) => ({
          level,
          layers: fileData.engineLevels[level - 1].layers.map((layer) => ({
            ...layer,
            colors: layers.find(({ name }) => name === layer.name).colors,
          })),
        })),
      };
      const selectedBefore = readEngineJets(withoutHalo(source));
      const afterData = relocated
        ? {
            ...withoutHalo(source),
            engineLevels: withoutHalo(source).engineLevels.map((entry) =>
              entry.level !== 1
                ? entry
                : {
                    ...entry,
                    layers: entry.layers.map((layer) => ({
                      ...layer,
                      colors: Array(2).fill(
                        layer.name === "outer" ? paintFile.schemes[0].canopyRoof : "#64caff",
                      ),
                    })),
                  },
            ),
          }
        : darkerJets(source, 0.5);
      const beforeData =
        inset && !profileSeam ? flightRoots(afterData, outboardRoot) : withoutHalo(source);
      const candidateData = inset
        ? {
            ...afterData,
            engineLevels: afterData.engineLevels.map((entry) => ({
              ...entry,
              layers: entry.layers.map((layer) =>
                layer.name === "outer" ? { ...layer, width: insetWidth } : layer,
              ),
            })),
          }
        : afterData;
      const before = readEngineJets(
        profileSeam ? flightRoots(candidateData, rootPosition) : beforeData,
      );
      const after = readEngineJets(
        relocated && mode === "forward" ? flightRoots(candidateData, rootPosition) : candidateData,
      );
      for (const level of [1, 2, 3]) {
        const live = travelJets(
          previous,
          previous,
          light ? LIGHT_FIELD.jets.shipLevels : undefined,
          level,
          mode === "forward" ? "forward" : "reverse",
        );
        const original = engineJets(selectedBefore, level);
        const swapped = engineJets(after, level);
        assert.deepEqual(
          original.layers,
          live.layers.filter(({ name }) => name !== "halo"),
        );
        if (!relocated) assert.deepEqual(swapped.layers[1].colors, original.layers[0].colors);
        if (relocated && level > 1 && !inset) assert.deepEqual(swapped.layers, original.layers);
        if (inset) {
          const base = engineJets(before, level);
          assert.deepEqual(swapped.layers[0], { ...base.layers[0], width: insetWidth });
          assert.deepEqual(swapped.layers[1], base.layers[1]);
        }
        if (relocated && mode === "retro") assert.deepEqual(swapped.headings, original.headings);
      }
      return {
        before,
        after,
        beforeRamps: ramps(
          profileSeam
            ? candidateData.engineLevels
            : inset
              ? beforeData.engineLevels
              : source.engineLevels,
        ),
        afterRamps: ramps(afterData.engineLevels),
      };
    });
    const review = Object.fromEntries(
      backgrounds.flatMap(({ id }, i) => [
        [id + "Before", selectedByField[i].beforeRamps],
        [id + "After", selectedByField[i].afterRamps],
      ]),
    );
    if (relocated) {
      for (const { id } of backgrounds) {
        const row = review[id + "After"][0];
        assert.deepEqual(row.outer, ["#2585d0", "#2585d0"]);
        assert.deepEqual(row.core, ["#64caff", "#64caff"]);
      }
    } else assert.deepEqual(review.sunflowerAfter[0].core, ["#1767b3", "#1767b3"]);
    if (palettesForReview) assert.deepEqual(review, palettesForReview);
    palettesForReview = review;
    if (rounded) {
      samples[mode] = comparison.speeds.map((speed) =>
        selectedByField.map(({ after }) =>
          headings.map((heading) => {
            const jets = engineJets(after, 1);
            const { x, y } = jets.headings[heading][0].axis;
            if (Math.abs(x) < Math.abs(y)) {
              return longer
                ? [
                    sample(jets, heading, speed, true, 0.25, true, true, undefined, false),
                    sample(jets, heading, speed, true, 0.25, true, true, undefined, true),
                  ]
                : [sample(jets, heading, speed, true, 0.25, true, true)];
            }
            if (longer) assert.equal(extendEndOn(jets, heading, []).extra, 0);
            if (tailFix)
              return [
                sample(jets, heading, speed, true, 0.25, true),
                ...roundedOptions.flatMap((option) => {
                  const base = sample(jets, heading, speed, true, 0.25, true, false, option);
                  const restored = { ...base, restoreUpperTail: true };
                  if (!tailEdge) return [base, restored];
                  const { apex, tail } = shipVertices();
                  const segment = [apex, tail].map((vertex) =>
                    screenPoint(projectAt(48, 48, rotate(SHIP_HEADINGS, heading, vertex))),
                  );
                  return [restored, { ...restored, tailSegment: segment }];
                }),
              ];
            return [
              sample(jets, heading, speed, true, 0.25, true),
              ...roundedOptions.map((option) =>
                sample(jets, heading, speed, true, 0.25, true, false, option),
              ),
            ];
          }),
        ),
      );
      if (tailEdge)
        comparison.inkBefore = Object.fromEntries(
          [1, 4].map((dpr) => [
            dpr,
            "data:image/png;base64," +
              readFileSync(resolve(tailProof, "forward-" + dpr + "x.png")).toString("base64"),
          ]),
        );
      comparison.controls = Object.fromEntries(
        [1, 4].map((dpr) => [
          dpr,
          "data:image/png;base64," +
            readFileSync(
              resolve(
                tailFix ? longerProof : longer ? roundedProof : spacingProof,
                "forward-" + dpr + "x.png",
              ),
            ).toString("base64"),
        ]),
      );
    } else
      samples[mode] = comparison.speeds.map((speed) =>
        selectedByField.map(({ before, after }) =>
          headings.map((heading) => [
            sample(
              engineJets(before, 1),
              heading,
              speed,
              mode === "forward",
              inset ? 0.25 : undefined,
              spacing,
            ),
            sample(
              engineJets(after, 1),
              heading,
              speed,
              mode === "forward",
              relocated ? 0.25 : undefined,
              profileSeam,
              spacing,
            ),
          ]),
        ),
      );
    if (inset)
      comparison.previous[mode] = Object.fromEntries(
        [1, 4].map((dpr) => [
          dpr,
          "data:image/png;base64," +
            readFileSync(
              resolve(
                rounded ? seamProof : spacing ? seamProof : profileSeam ? insetProof : outboard,
                mode + "-" + dpr + "x.png",
              ),
            ).toString("base64"),
        ]),
      );
    continue;
  }
  await writeFile(resolve(output, file), json(candidate));
  const jets = engineJets(next, 1);
  if (!comparison) {
    samples[mode] = headings.map((heading) => sample(jets, heading, 1, false));
    continue;
  }
  const reviewRamps = {
    priorMockAndProductionPhantom: ramps(fileData.engineLevels),
    productionSunflower: ramps(fieldArt.lightField.jets.shipLevels),
    proposedAllFields: ramps(candidate.engineLevels),
  };
  if (palettesForReview) assert.deepEqual(reviewRamps, palettesForReview);
  palettesForReview = reviewRamps;
  const original = engineJets(before, 1);
  samples[mode] = comparison.speeds.map((speed) =>
    headings.map((heading) => [
      sample(original, heading, speed, false),
      sample(jets, heading, speed, mode === "forward"),
    ]),
  );
  comparison.previous[mode] = Object.fromEntries(
    [1, 4].map((dpr) => [
      dpr,
      "data:image/png;base64," +
        readFileSync(resolve(baseline, mode + "-" + dpr + "x.png")).toString("base64"),
    ]),
  );
}

// Chromium rasterizes the existing material SVG and plume paths. Keep the keyline reach
// integral on the sample grid even in the 1x crop.
async function render({
  cssHex,
  opaqueBounds,
  ink,
  growth,
  threshold,
  hulls,
  samples,
  headings,
  backgrounds,
  comparison,
}) {
  const side = comparison?.rounded ? 60 : 56;
  const oversample = growth === 0.25 || comparison?.relocated ? 4 : 2;
  const displaySide = 42;
  function canvas(width, height = width) {
    const element = document.createElement("canvas");
    element.width = width;
    element.height = height;
    return element.getContext("2d", { willReadFrequently: true });
  }
  function polygon(points) {
    const path = new Path2D();
    path.moveTo(points[0].x, points[0].y);
    for (const { x, y } of points.slice(1)) path.lineTo(x, y);
    path.closePath();
    return path;
  }
  async function load(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }
  const hullImages = await Promise.all(hulls.map(load));

  function alphaBounds(rgba, size) {
    let covered = 0;
    const bounds = opaqueBounds(size, size, (x, y) => {
      if (!rgba[(y * size + x) * 4 + 3]) return false;
      covered++;
      return true;
    });
    return bounds
      ? [bounds.left, bounds.top, bounds.right - 1, bounds.bottom - 1, covered]
      : [size, size, -1, -1, 0];
  }

  function connectedSamples(rgba, size) {
    const start = rgba.findIndex((value, index) => index % 4 === 3 && value > 0);
    if (start === -1) return 0;
    const pending = [(start - 3) / 4];
    const visited = new Uint8Array(size * size);
    visited[pending[0]] = 1;
    for (let i = 0; i < pending.length; i++) {
      const at = pending[i];
      for (const next of [at - 1, at + 1, at - size, at + size]) {
        // The proof separately checks that the crop has transparent margins.
        if (!rgba[next * 4 + 3] || visited[next]) continue;
        visited[next] = 1;
        pending.push(next);
      }
    }
    return pending.length;
  }

  function measureAttachment(sprite, image, rear, hull, nonTail) {
    const n = hull.canvas.width;
    const matrix = hull.getTransform();
    const scale = matrix.a;
    const bodyAlpha = hull.getImageData(0, 0, n, n).data;
    const mask = canvas(n);
    const measure = canvas(n);
    mask.setTransform(matrix);
    measure.setTransform(matrix);
    const restore = new Path2D();
    for (const points of sprite.mask) restore.addPath(polygon(points));
    if (sprite.restoreRear) restore.addPath(rear);
    if (nonTail) mask.clip(nonTail, "evenodd");
    else if (sprite.restoreProfile !== 1) mask.clip(restore);
    mask.drawImage(image, -displaySide / 2, -displaySide / 2, displaySide, displaySide);
    const restoreAlpha = mask.getImageData(0, 0, n, n).data;
    return sprite.plumes
      .filter((_, i) => i % 2 === 0)
      .map(({ points }, index) => {
        const probe = sprite.insetProbes?.[index];
        const midpoint = nonTail ? sprite.rootMoves[index].midpoint : null;
        let outerSample = -Infinity;
        let visibleTip = -Infinity;
        measure.clearRect(-side / 2, -side / 2, side, side);
        measure.fill(polygon(points));
        const plume = measure.getImageData(0, 0, n, n).data;
        let samples = 0;
        let overlap = 0;
        let occluded = 0;
        let midpointContact = 0;
        let tailBehind = 0;
        const overlapRows = new Set();
        for (let i = 3; i < plume.length; i += 4) {
          if (plume[i] < 128) continue;
          samples++;
          if (probe) {
            const pixel = (i - 3) / 4;
            const x = ((pixel % n) + 0.5 - n / 2) / scale;
            const y = (Math.floor(pixel / n) + 0.5 - n / 2) / scale;
            outerSample = Math.max(
              outerSample,
              probe.outward * (x * probe.lateral.x + y * probe.lateral.y),
            );
          }
          if (sprite.reachAxis && restoreAlpha[i] < 128) {
            const pixel = (i - 3) / 4;
            const x = ((pixel % n) + 0.5 - n / 2) / scale;
            const y = (Math.floor(pixel / n) + 0.5 - n / 2) / scale;
            visibleTip = Math.max(visibleTip, x * sprite.reachAxis.x + y * sprite.reachAxis.y);
          }
          if (bodyAlpha[i] >= 128) {
            overlap++;
            overlapRows.add(Math.floor(i / 4 / n));
            if (nonTail && restoreAlpha[i] < 128) tailBehind++;
            if (midpoint) {
              const pixel = (i - 3) / 4;
              const x = ((pixel % n) + 0.5 - n / 2) / scale;
              const y = (Math.floor(pixel / n) + 0.5 - n / 2) / scale;
              const axis = sprite.rootMoves[index].axis;
              const dx = x - midpoint.x;
              const dy = y - midpoint.y;
              if (
                Math.abs(-axis.y * dx + axis.x * dy) <= 0.26 &&
                dx * axis.x + dy * axis.y >= 0 &&
                dx * axis.x + dy * axis.y <= 0.53
              )
                midpointContact++;
            }
          }
          if (restoreAlpha[i] >= 128) occluded++;
        }
        if (midpoint && !midpointContact) throw Error("Rounded root midpoint detached before ink");
        if (!overlap || occluded >= samples)
          throw Error("Forward plume detached or fully occluded");
        if (
          sprite.restoreProfile === 1 &&
          sprite.rootMoves &&
          (overlapRows.size / scale < (comparison.spacing ? 2.75 : 4) || occluded !== overlap)
        ) {
          throw Error("Profile base contact broke or covered the hull");
        }
        return {
          ...(comparison?.profileSeam ? { overlapRowsLogical: overlapRows.size / scale } : {}),
          overlapLogicalPx2: overlap / scale ** 2,
          occludedLogicalPx2: occluded / scale ** 2,
          plumeLogicalPx2: samples / scale ** 2,
          ...(sprite.reachAxis ? { visibleTipFromPivotLogical: visibleTip } : {}),
          ...(midpoint
            ? {
                midpointContactLogicalPx2: midpointContact / scale ** 2,
                tailBehindLogicalPx2: tailBehind / scale ** 2,
              }
            : {}),
          ...(probe
            ? {
                rootInsetLogical: probe.rootInsetLogical,
                shoulderInsetLogical: probe.shoulderInsetLogical,
                rasterShoulderInsetLogical:
                  probe.tip -
                  probe.ink -
                  outerSample -
                  (Math.abs(probe.lateral.x) + Math.abs(probe.lateral.y)) / (2 * scale),
              }
            : {}),
        };
      });
  }

  function foreground(sprite, image, dpr) {
    const scale = dpr * oversample;
    const deviceSide = side * dpr;
    const n = side * scale;
    const base = canvas(n);
    const shape = canvas(n);
    const horizontal = canvas(n);
    const outlined = canvas(n);
    base.setTransform(scale, 0, 0, scale, n / 2, n / 2);
    const hull = () =>
      base.drawImage(image, -displaySide / 2, -displaySide / 2, displaySide, displaySide);
    const rear = new Path2D();
    const frame = 96;
    const frameToDisplay = new DOMMatrix()
      .translate(-displaySide / 2, -displaySide / 2)
      .scale(displaySide / frame);
    for (const path of sprite.rear ?? []) rear.addPath(new Path2D(path), frameToDisplay);
    let nonTail;
    let tailPath;
    if (sprite.tailBehind) {
      nonTail = new Path2D();
      nonTail.rect(-side / 2, -side / 2, side, side);
      tailPath = new Path2D();
      for (const path of sprite.tail) tailPath.addPath(new Path2D(path), frameToDisplay);
      nonTail.addPath(tailPath);
    }
    const upper =
      sprite.tailBehind && comparison?.tailFix
        ? Number(sprite.rootMoves[1].midpoint.y < sprite.rootMoves[0].midpoint.y)
        : null;
    if (sprite.rear) hull();
    const nativeHull = canvas(deviceSide);
    if (sprite.rear) nativeHull.drawImage(base.canvas, 0, 0, deviceSide, deviceSide);
    const attachment =
      comparison?.relocated && sprite.front && sprite.edgeGrowth !== undefined
        ? measureAttachment(sprite, image, rear, base, nonTail)
        : undefined;
    base.clearRect(-side / 2, -side / 2, side, side);

    const exhaust = () => {
      for (const { alpha, color, points } of sprite.plumes) {
        base.globalAlpha = alpha;
        base.fillStyle = cssHex(color);
        base.fill(polygon(points));
      }
      base.globalAlpha = 1;
    };
    if (nonTail) {
      hull();
      exhaust();
      base.save();
      base.clip(nonTail, "evenodd");
      hull();
      base.restore();
      if (sprite.restoreUpperTail) {
        const { points } = sprite.plumes[upper * 2];
        const left = Math.min(...points.map(({ x }) => x)) - 0.25;
        const top = Math.min(...points.map(({ y }) => y)) - 0.25;
        const right = Math.max(...points.map(({ x }) => x)) + 0.25;
        const bottom = Math.max(...points.map(({ y }) => y)) + 0.25;
        const upperBounds = new Path2D();
        upperBounds.rect(left, top, right - left, bottom - top);
        base.save();
        base.clip(upperBounds);
        base.clip(tailPath);
        base.globalCompositeOperation = "source-atop";
        hull();
        base.restore();
      }
    } else if (sprite.restoreProfile === 1) {
      exhaust();
      hull();
    } else if (sprite.front) {
      hull();
      exhaust();
      for (const points of sprite.mask) {
        base.save();
        base.clip(polygon(points));
        hull();
        base.restore();
      }
      if (sprite.restoreRear) {
        base.save();
        base.clip(rear);
        hull();
        base.restore();
      }
      if (sprite.restoreProfile) {
        base.save();
        base.globalAlpha = sprite.restoreProfile;
        hull();
        base.restore();
      }
    } else {
      exhaust();
      hull();
    }

    let segmentStamp;
    let nearOccludedInkSamples;
    if (sprite.tailSegment) {
      const stroke = canvas(n);
      const plumeMask = canvas(n);
      const matrix = base.getTransform();
      stroke.setTransform(matrix);
      plumeMask.setTransform(matrix);
      const [a, b] = sprite.tailSegment;
      stroke.strokeStyle = cssHex(ink);
      stroke.lineWidth = 2 * (sprite.edgeGrowth ?? growth);
      stroke.lineCap = "butt";
      stroke.beginPath();
      stroke.moveTo(a.x, a.y);
      stroke.lineTo(b.x, b.y);
      stroke.stroke();
      plumeMask.fill(polygon(sprite.plumes[upper * 2].points));
      stroke.save();
      stroke.resetTransform();
      stroke.globalCompositeOperation = "destination-in";
      stroke.drawImage(plumeMask.canvas, 0, 0);
      stroke.restore();
      stroke.globalCompositeOperation = "destination-out";
      stroke.drawImage(image, -displaySide / 2, -displaySide / 2, displaySide, displaySide);
      const beforeNear = stroke.getImageData(0, 0, n, n).data;
      stroke.fill(polygon(sprite.plumes[(1 - upper) * 2].points));
      const afterNear = stroke.getImageData(0, 0, n, n).data;
      nearOccludedInkSamples = 0;
      for (let i = 3; i < beforeNear.length; i += 4) {
        if (beforeNear[i] > afterNear[i]) nearOccludedInkSamples++;
      }

      // This stroke is an interior layer. Its mask cannot change the shared exterior alpha.
      base.save();
      base.resetTransform();
      base.globalCompositeOperation = "source-atop";
      base.drawImage(stroke.canvas, 0, 0);
      base.restore();
      const reducedStamp = canvas(deviceSide);
      reducedStamp.drawImage(stroke.canvas, 0, 0, deviceSide, deviceSide);
      segmentStamp = reducedStamp.getImageData(0, 0, deviceSide, deviceSide).data;
    }

    const hullAndJets = base.getImageData(0, 0, n, n).data;
    const mask = shape.createImageData(n, n);
    const color = [ink >> 16, (ink >> 8) & 255, ink & 255];
    for (let i = 0; i < hullAndJets.length; i += 4) {
      if (hullAndJets[i + 3] >= threshold * 255) mask.data.set([...color, 255], i);
    }
    shape.putImageData(mask, 0, 0);
    const reach = (sprite.edgeGrowth ?? growth) * scale;
    // Fill every offset within the hull's square kernel. At high density, eight isolated
    // copies can leave a split at a plume tip narrower than the offset.
    for (let offset = -reach; offset <= reach; offset++) {
      horizontal.drawImage(shape.canvas, offset, 0);
    }
    for (let offset = -reach; offset <= reach; offset++) {
      outlined.drawImage(horizontal.canvas, 0, offset);
    }

    // Read back the ink pass, including its measured extension at all four extrema.
    const grown = outlined.getImageData(0, 0, n, n).data;
    const sourceBounds = alphaBounds(mask.data, n);
    const grownBounds = alphaBounds(grown, n);
    const extension = sourceBounds.slice(0, 4).map((value, i) => Math.abs(grownBounds[i] - value));
    if (extension.some((value) => value !== reach)) throw Error("Outline width mismatch");
    let dilatedSamples = 0;
    for (let i = 0; i < grown.length; i += 4) {
      if (mask.data[i + 3] && !grown[i + 3]) throw Error("Hole in the source mask");
      if (!grown[i + 3] || mask.data[i + 3]) continue;
      if (grown[i] !== color[0] || grown[i + 1] !== color[1] || grown[i + 2] !== color[2]) {
        throw Error("Outline ink mismatch");
      }
      dilatedSamples++;
    }
    const connected = connectedSamples(grown, n);
    if (connected !== grownBounds[4]) throw Error("Disconnected hull or plume silhouette");

    outlined.drawImage(base.canvas, 0, 0);
    const colored = outlined.getImageData(0, 0, n, n).data;
    for (let i = 0; i < colored.length; i += 4) {
      if (hullAndJets[i + 3] !== 255) continue;
      for (let c = 0; c < 4; c++) {
        if (colored[i + c] !== hullAndJets[i + c]) throw Error("Ink changed opaque interior");
      }
    }

    const native = canvas(deviceSide);
    native.drawImage(outlined.canvas, 0, 0, deviceSide, deviceSide);
    const rgba = native.getImageData(0, 0, deviceSide, deviceSide).data;
    const [left, top, right, bottom, covered] = alphaBounds(rgba, deviceSide);
    if (
      !covered ||
      left === 0 ||
      top === 0 ||
      right === deviceSide - 1 ||
      bottom === deviceSide - 1
    ) {
      throw Error(
        "Empty or clipped crop " +
          JSON.stringify({ left, top, right, bottom, deviceSide, tailBehind: sprite.tailBehind }),
      );
    }
    function visibleMaterial(path, topOnly = false, missing) {
      const mask = canvas(deviceSide);
      mask.setTransform(dpr, 0, 0, dpr, deviceSide / 2, deviceSide / 2);
      mask.fill(path);
      const region = mask.getImageData(0, 0, deviceSide, deviceSide).data;
      const body = nativeHull.getImageData(0, 0, deviceSide, deviceSide).data;
      let eligible = 0;
      let visible = 0;
      const limit = topOnly ? rgba.length / 2 : rgba.length;
      for (let i = 0; i < limit; i += 4) {
        if (region[i + 3] < 128 || body[i + 3] < 250) continue;
        eligible++;
        if ([0, 1, 2].every((channel) => Math.abs(body[i + channel] - rgba[i + channel]) <= 8)) {
          visible++;
        } else if (missing) missing.push(i / 4);
      }
      return { eligible, visible };
    }
    const visibleRearPixels = sprite.rear ? visibleMaterial(rear).visible : undefined;
    let tail;
    let tailAttribution;
    if (sprite.tail) {
      const path = new Path2D();
      for (const fragment of sprite.tail) path.addPath(new Path2D(fragment), frameToDisplay);
      const missing = upper === null ? null : [];
      tail = visibleMaterial(path, false, missing);
      if (missing) {
        const coverage = [upper, 1 - upper].map((mouth) => {
          const plume = canvas(n);
          plume.setTransform(base.getTransform());
          plume.clip(path);
          for (const { points } of sprite.plumes.slice(mouth * 2, mouth * 2 + 2))
            plume.fill(polygon(points));
          const reduced = canvas(deviceSide);
          reduced.drawImage(plume.canvas, 0, 0, deviceSide, deviceSide);
          return reduced.getImageData(0, 0, deviceSide, deviceSide).data;
        });
        tailAttribution = missing.map((i) => ({
          x: i % deviceSide,
          y: Math.floor(i / deviceSide),
          upperAlpha: coverage[0][i * 4 + 3],
          lowerAlpha: coverage[1][i * 4 + 3],
        }));
      }
    }
    let upperWing;
    let wings;
    if (sprite.wing) {
      const path = new Path2D();
      for (const fragment of sprite.wing) path.addPath(new Path2D(fragment), frameToDisplay);
      upperWing = visibleMaterial(path, true);
      if (comparison?.spacing) wings = visibleMaterial(path);
    }
    return {
      native,
      rgba,
      ...(segmentStamp ? { segmentStamp } : {}),
      metrics: {
        ...(visibleRearPixels === undefined ? {} : { visibleRearPixels }),
        ...(attachment ? { attachment } : {}),
        ...(tail ? { tail } : {}),
        ...(tailAttribution ? { tailAttribution } : {}),
        ...(sprite.tailSegment ? { tailSegment: sprite.tailSegment, nearOccludedInkSamples } : {}),
        ...(upperWing ? { upperWing } : {}),
        ...(wings ? { wings } : {}),
        ...(sprite.rootMoves ? { rootMoves: sprite.rootMoves } : {}),
        bounds: [left, top, right, bottom],
        covered,
        dilatedSamples,
        axialExtensionDevicePx: extension.map((value) => value / oversample),
        connectedSamples: connected,
      },
    };
  }

  function pasteCrop(sheet, { native, rgba }, field, x, y, tile) {
    sheet.drawImage(native.canvas, x, y);
    const actual = sheet.getImageData(x, y, tile, tile).data;
    let delta = 0;
    for (let i = 0; i < actual.length; i += 4) {
      const alpha = rgba[i + 3] / 255;
      for (let c = 0; c < 3; c++) {
        const expected = Math.round(rgba[i + c] * alpha + field[c] * (1 - alpha));
        delta = Math.max(Math.abs(expected - actual[i + c]), delta);
      }
    }
    return { actual, delta };
  }

  if (comparison) {
    const results = [];
    for (const [mode, speedGroups] of Object.entries(samples)) {
      for (const dpr of [1, 4]) {
        const tile = side * dpr;
        const gutter = 130;
        const top = 45;
        const labels = comparison.tailFix
          ? [
              ["Before", "After"],
              ["Before", "After"],
              ["Original", "A Before", "A After", "B Before", "B After"],
              ["Original", "A Before", "A After", "B Before", "B After"],
            ]
          : comparison.longer
            ? [
                ["Before", "After"],
                ["Before", "After"],
                ["Before", "A", "B"],
                ["Before", "A", "B"],
              ]
            : comparison.rounded
              ? [["Before", "A", "B"], ["Before", "A", "B"], ["Ref"], ["Ref"]]
              : headings.map(() => ["Before", "After"]);
        const starts = labels.map((_, i) =>
          labels.slice(0, i).reduce((sum, row) => sum + row.length, 0),
        );
        const columns = labels.flat().length;
        const sheet = canvas(gutter + columns * tile, top + backgrounds.length * 2 * tile);
        const inkBeforeImage = comparison.inkBefore ? await load(comparison.inkBefore[dpr]) : null;
        const inkBefore = inkBeforeImage
          ? canvas(inkBeforeImage.width, inkBeforeImage.height)
          : null;
        if (inkBefore) inkBefore.drawImage(inkBeforeImage, 0, 0);
        const controlImage = comparison.controls ? await load(comparison.controls[dpr]) : null;
        const controls = controlImage ? canvas(controlImage.width, controlImage.height) : null;
        if (controls) controls.drawImage(controlImage, 0, 0);
        const priorImage = comparison.previous[mode]
          ? await load(comparison.previous[mode][dpr])
          : null;
        const oldSheet = priorImage ? canvas(priorImage.width, priorImage.height) : null;
        if (oldSheet) oldSheet.drawImage(priorImage, 0, 0);
        sheet.fillStyle = "#191724";
        sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
        sheet.font = "13px sans-serif";
        sheet.textBaseline = "middle";
        sheet.fillStyle = "#f3efe7";
        sheet.fillText(
          comparison.tailFix
            ? (comparison.tailEdge ? "Tail edge · " : "Tail restore · ") + dpr + "×"
            : mode + " · " + dpr + "× · 42 logical px",
          8,
          14,
        );
        sheet.font = comparison.tailFix ? "10px sans-serif" : "11px sans-serif";
        headings.forEach((heading, column) => {
          labels[column].forEach((label, version) => {
            const x = gutter + (starts[column] + version) * tile;
            sheet.fillText(heading + " " + label, x + 2, 32);
          });
        });
        sheet.font = "13px sans-serif";
        const crops = [];
        let comparedPixels = 0;
        let maxCompositingDelta = 0;
        for (const [speedIndex, sprites] of speedGroups.entries()) {
          const speed = comparison.speeds[speedIndex];
          for (const [fieldIndex, { id, color }] of backgrounds.entries()) {
            const fieldSprites = comparison.alternate ? sprites[fieldIndex] : sprites;
            const set = fieldSprites.map((pair, column) =>
              pair.map((sprite) => foreground(sprite, hullImages[column], dpr)),
            );
            if (comparison.inset && !comparison.rounded) {
              for (const [before, after] of set) {
                if (
                  comparison.profileSeam &&
                  !comparison.spacing &&
                  !after.metrics.rootMoves &&
                  after.rgba.some((value, i) => value !== before.rgba[i])
                ) {
                  throw Error("End-on control changed");
                }
                if (
                  comparison.profileSeam &&
                  (comparison.spacing || after.metrics.rootMoves) &&
                  after.metrics.upperWing.visible < before.metrics.upperWing.visible
                ) {
                  throw Error("Profile plume obscured the upper wing");
                }
                if (
                  comparison.spacing &&
                  (after.metrics.wings.visible !== after.metrics.wings.eligible ||
                    after.metrics.attachment.some(
                      ({ rasterShoulderInsetLogical }) => rasterShoulderInsetLogical < 0.9,
                    ))
                ) {
                  throw Error("Wing coverage or raster inset regressed");
                }
                if (after.metrics.tail.visible < before.metrics.tail.visible) {
                  throw Error("Wider plume obscured visible tail");
                }
              }
            }
            if (comparison.longer) {
              for (const [before, after] of set.slice(0, 2)) {
                if (
                  after.metrics.tail.visible !== before.metrics.tail.visible ||
                  after.metrics.wings.visible !== before.metrics.wings.visible ||
                  after.metrics.attachment.some(
                    (plume, i) =>
                      plume.visibleTipFromPivotLogical -
                        before.metrics.attachment[i].visibleTipFromPivotLogical <
                      1,
                  )
                ) {
                  throw Error("End-on length or tail visibility regressed");
                }
              }
            }
            if (comparison.tailFix) {
              for (const pair of set.slice(2)) {
                for (const index of [1, 3]) {
                  const before = pair[index].metrics;
                  const after = pair[index + 1].metrics;
                  if (
                    !comparison.tailEdge &&
                    (!before.tailAttribution.length ||
                      before.tailAttribution.some(
                        ({ upperAlpha, lowerAlpha }) => !upperAlpha || lowerAlpha,
                      ))
                  )
                    throw Error("Tail occlusion did not isolate to the upper plume");
                  if (
                    pair[index].rgba.some(
                      (value, i) => i % 4 === 3 && value !== pair[index + 1].rgba[i],
                    )
                  )
                    throw Error("Tail restore changed exterior alpha");
                  if (comparison.tailEdge) {
                    const old = pair[index].rgba;
                    const { rgba: changed, segmentStamp } = pair[index + 1];
                    let present = 0;
                    let darkened = 0;
                    let maxStampAlpha = 0;
                    for (let i = 0; i < changed.length; i += 4) {
                      const alpha = segmentStamp[i + 3];
                      maxStampAlpha = Math.max(maxStampAlpha, alpha);
                      if (alpha) present++;
                      const delta = [0, 1, 2].map((c) => Math.abs(changed[i + c] - old[i + c]));
                      if (Math.max(...delta) <= 1) continue;
                      if (!alpha) throw Error("Pixel changed outside the tail segment stamp");
                      if (
                        changed[i] + changed[i + 1] + changed[i + 2] <
                        old[i] + old[i + 1] + old[i + 2]
                      )
                        darkened++;
                    }
                    if (!darkened) throw Error("Tail segment drew no visible ink");
                    after.inkEvidence = { present, darkened, maxStampAlpha };
                  }
                  if (
                    after.tail.visible !== after.tail.eligible ||
                    after.wings.visible !== before.wings.visible ||
                    JSON.stringify(after.attachment.map((p) => p.midpointContactLogicalPx2)) !==
                      JSON.stringify(before.attachment.map((p) => p.midpointContactLogicalPx2))
                  )
                    throw Error("Tail, wing or midpoint visibility check failed");
                }
              }
            }
            if (comparison.rounded) {
              for (const pair of set)
                for (const crop of pair.slice(1)) {
                  if (crop.metrics.wings.visible !== crop.metrics.wings.eligible)
                    throw Error("Rounded-profile plume obscured a wing");
                }
            }
            if (comparison.alternate && !comparison.relocated) {
              for (const [before, after] of set) {
                if (before.rgba.some((value, i) => i % 4 === 3 && value !== after.rgba[i])) {
                  throw Error("Palette swap changed the foreground alpha mask");
                }
              }
            }
            if (comparison.alternate || fieldIndex === 0) {
              set.forEach((pair, column) =>
                pair.forEach(({ metrics, native }, version) =>
                  crops.push({
                    ...metrics,
                    heading: headings[column],
                    speed,
                    variant: comparison.rounded
                      ? labels[column][version]
                      : version
                        ? "after"
                        : "before",
                    ...(comparison.alternate ? { field: id } : {}),
                    png: native.canvas.toDataURL(),
                  }),
                ),
              );
            }
            const y = top + (speedIndex * backgrounds.length + fieldIndex) * tile;
            sheet.fillStyle = "#f3efe7";
            sheet.fillText(id + " · " + Math.round(speed * 100) + "%", 8, y + tile / 2);
            sheet.fillStyle = color;
            sheet.fillRect(gutter, y, columns * tile, tile);
            const field = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
            for (const [column, pair] of set.entries()) {
              for (const [version, crop] of pair.entries()) {
                const x = gutter + (starts[column] + version) * tile;
                const { actual, delta } = pasteCrop(sheet, crop, field, x, y, tile);
                maxCompositingDelta = Math.max(delta, maxCompositingDelta);
                if (comparison.tailEdge && column >= 2 && [1, 3].includes(version)) {
                  const sourceColumn = (column - 2) * 4 + version;
                  const reference = inkBefore.getImageData(
                    130 + sourceColumn * tile,
                    45 + speedIndex * tile,
                    tile,
                    tile,
                  ).data;
                  if (reference.some((value, i) => value !== actual[i]))
                    throw Error("Frozen 805348e9 tail restore changed");
                  comparedPixels += tile * tile;
                }
                if (
                  comparison.tailFix &&
                  (column < 2 ||
                    version === 0 ||
                    (!comparison.tailEdge && [1, 3].includes(version)))
                ) {
                  const offset = version === 3 ? 2 : version;
                  const sourceColumn = [0, 2, 4, 7][column] + offset;
                  const reference = controls.getImageData(
                    130 + sourceColumn * tile,
                    45 + speedIndex * tile,
                    tile,
                    tile,
                  ).data;
                  if (reference.some((value, i) => value !== actual[i]))
                    throw Error("Frozen 08fc3bac control changed");
                  comparedPixels += tile * tile;
                }
                if (comparison.longer && !comparison.tailFix && (column >= 2 || version === 0)) {
                  const sourceColumn = [6, 7, 0, 3][column] + version;
                  const reference = controls.getImageData(
                    130 + sourceColumn * tile,
                    45 + speedIndex * tile,
                    tile,
                    tile,
                  ).data;
                  if (reference.some((value, i) => value !== actual[i]))
                    throw Error("Frozen profile option or end-on Before changed");
                  comparedPixels += tile * tile;
                }
                if (comparison.rounded && !comparison.longer && version === 0) {
                  const oldTile = 56 * dpr;
                  const padding = (tile - oldTile) / 2;
                  const reference = (column < 2 ? oldSheet : controls).getImageData(
                    130 + (column * 2 + 1) * oldTile,
                    45 + speedIndex * oldTile,
                    oldTile,
                    oldTile,
                  ).data;
                  const centered = sheet.getImageData(
                    x + padding,
                    y + padding,
                    oldTile,
                    oldTile,
                  ).data;
                  if (reference.some((value, i) => value !== centered[i]))
                    throw Error("Frozen baseline or end-on reference changed");
                  comparedPixels += oldTile * oldTile;
                }
                if (comparison.inset && !comparison.rounded && version === 0) {
                  const oldHeadings = comparison.spacing
                    ? [24, 56, 40, 8]
                    : comparison.profileSeam
                      ? [40, 8, 24]
                      : [8, 24, 40];
                  const oldIndex = oldHeadings.indexOf(headings[column]);
                  if (oldIndex >= 0) {
                    const oldColumn = oldIndex * 2 + 1;
                    const prior = oldSheet.getImageData(
                      130 + oldColumn * tile,
                      45 + speedIndex * (comparison.profileSeam ? 1 : 2) * tile,
                      tile,
                      tile,
                    ).data;
                    if (prior.some((value, i) => value !== actual[i]))
                      throw Error("Frozen before crop mismatch");
                    comparedPixels += tile * tile;
                  }
                }
                if (comparison.alternate || speed !== 1 || version !== 0) continue;
                const prior = oldSheet.getImageData(
                  112 + comparison.headingColumns[column] * tile,
                  43 + comparison.fieldRows[fieldIndex] * tile,
                  tile,
                  tile,
                ).data;
                if (prior.some((value, i) => value !== actual[i]))
                  throw Error("797c0eac2 crop mismatch");
                comparedPixels += tile * tile;
              }
            }
          }
        }
        if (maxCompositingDelta > 2) throw Error("Field changed foreground beyond blend rounding");
        let image = sheet.canvas;
        if (comparison.tailFix) {
          const selected = [
            starts[2] + 1,
            starts[2] + 2,
            starts[2] + 3,
            starts[2] + 4,
            starts[3] + 1,
            starts[3] + 2,
            starts[3] + 3,
            starts[3] + 4,
          ];
          const compact = canvas(gutter + selected.length * tile, sheet.canvas.height);
          const height = compact.canvas.height;
          compact.drawImage(sheet.canvas, 0, 0, gutter, height, 0, 0, gutter, height);
          selected.forEach((column, i) =>
            compact.drawImage(
              sheet.canvas,
              gutter + column * tile,
              0,
              tile,
              height,
              gutter + i * tile,
              0,
              tile,
              height,
            ),
          );
          image = compact.canvas;
        }
        let detail;
        if (comparison.tailEdge && dpr === 4) {
          const width = 80;
          const height = 80;
          const labelWidth = 102;
          const zoom = canvas(labelWidth + 8 * width, top + 2 * height);
          zoom.fillStyle = "#191724";
          zoom.fillRect(0, 0, zoom.canvas.width, zoom.canvas.height);
          zoom.fillStyle = "#f3efe7";
          zoom.font = "11px sans-serif";
          zoom.fillText("Tail crops · 4×", 8, 16);
          for (let i = 0; i < 8; i++) {
            const heading = i < 4 ? 24 : 56;
            const label = labels[i < 4 ? 2 : 3][(i % 4) + 1];
            const x = labelWidth + i * width;
            zoom.fillText(heading + " " + label, x + 3, 33);
            const sourceX = gutter + i * tile + tile / 2 + (i < 4 ? 42 : -42) - width / 2;
            for (let row = 0; row < 2; row++) {
              const sourceY = top + row * tile + tile / 2 - 15 - height / 2;
              zoom.drawImage(
                image,
                sourceX,
                sourceY,
                width,
                height,
                x,
                top + row * height,
                width,
                height,
              );
            }
          }
          zoom.fillText("60%", 8, top + height / 2);
          zoom.fillText("100%", 8, top + height + height / 2);
          detail = zoom.canvas.toDataURL();
        }
        results.push({
          ...(detail ? { detail } : {}),
          mode,
          dpr,
          tile,
          comparedPixels,
          maxCompositingDelta,
          crops,
          png: image.toDataURL(),
        });
      }
    }
    return results;
  }

  const results = [];
  for (const [mode, sprites] of Object.entries(samples)) {
    for (const dpr of [1, 2, 4]) {
      const tile = side * dpr;
      const gutter = 112;
      const top = 43;
      const sheet = canvas(gutter + headings.length * tile, top + backgrounds.length * tile);
      sheet.fillStyle = "#191724";
      sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
      sheet.fillStyle = "#f3efe7";
      sheet.font = "13px sans-serif";
      sheet.textBaseline = "middle";
      sheet.fillText(mode + " · " + dpr + "×", 8, 15);
      headings.forEach((heading, i) =>
        sheet.fillText(String(heading), gutter + i * tile + tile / 2 - 6, 31),
      );
      const crops = sprites.map((sprite, i) => foreground(sprite, hullImages[i], dpr));

      let maxCompositingDelta = 0;
      backgrounds.forEach(({ id, color }, row) => {
        const y = top + row * tile;
        sheet.fillStyle = "#f3efe7";
        sheet.fillText(id[0].toUpperCase() + id.slice(1), 8, y + tile / 2);
        sheet.fillStyle = color;
        sheet.fillRect(gutter, y, headings.length * tile, tile);
        const field = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
        crops.forEach((crop, column) => {
          const x = gutter + column * tile;
          const { delta } = pasteCrop(sheet, crop, field, x, y, tile);
          maxCompositingDelta = Math.max(delta, maxCompositingDelta);
        });
      });
      if (maxCompositingDelta > 2) throw Error("Field changed foreground beyond blend rounding");
      results.push({
        mode,
        dpr,
        maxCompositingDelta,
        tile,
        crops: crops.map(({ metrics, native }, i) => ({
          ...metrics,
          heading: headings[i],
          png: native.canvas.toDataURL(),
        })),
        png: sheet.canvas.toDataURL(),
      });
    }
  }
  return results;
}

const moduleName = process.env.PLAYWRIGHT_MODULE ?? "playwright";
const { chromium } = await import(moduleName);
const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  channel: "chromium",
});
const bytes = (png) => Buffer.from(png.split(",")[1], "base64");
try {
  const page = await browser.newPage();
  // Playwright serializes render without its imports. The Kit helpers must stay self-contained.
  const bounds = await page.evaluateHandle(`(${opaqueBounds})`);
  const colour = await page.evaluateHandle(`(${cssHex})`);
  const results = await page.evaluate(render, {
    cssHex: colour,
    opaqueBounds: bounds,
    backgrounds,
    comparison,
    growth,
    headings,
    hulls,
    ink,
    samples,
    threshold: KEYLINE_ALPHA,
  });
  for (const result of results) {
    const { png, mode, dpr } = result;
    await writeFile(resolve(output, mode + "-" + dpr + "x.png"), bytes(png));
    delete result.png;
    if (result.detail) {
      await writeFile(resolve(output, "tail-detail-4x.png"), bytes(result.detail));
      delete result.detail;
    }
    for (const crop of result.crops) {
      crop.foregroundSha256 = createHash("sha256").update(bytes(crop.png)).digest("hex");
      delete crop.png;
    }
  }
  const swatch = (color) =>
    '<span style="display:inline-block;background:' +
    color +
    ';width:1em;height:1em;border:1px solid #aaa;vertical-align:middle"></span> ' +
    color;
  const paletteTable = comparison
    ? "<h2>Engine 1 palette reference</h2>" +
      (tailEdge
        ? "<p>Only the exposed apex-to-tail corner segment gains ink. The far plume lies behind it, and the near plume can cover it.</p>"
        : tailFix
          ? "<p>Profiles 24 and 56 at 42 logical px. Before and After show A and B at both thrust levels. Only the tail draw over the upper flame changes. The frozen end-on and original profile controls passed.</p>"
          : longer
            ? "<p>Only the end-on forward plumes change. Profile Before, A and B match bcfbe3a7 pixel-for-pixel.</p>"
            : rounded
              ? "<p>Forward profiles at 42 logical px. Before is 77fb19b9. A and B move the flame bodies back along exhaust. End-on references are pixel-identical to c0e4bddc.</p>"
              : spacing
                ? "<p>Before matches 77fb19b9 exactly. The new forward plumes narrow in profile and widen inward in end-on views. The profile cap still follows the projected hull.</p>"
                : profileSeam
                  ? "<p>24, 40 and 8 Before match the frozen bca70eaf sheet. Heading 56 Before uses the same recipe mirrored through the model. The two profile starts follow the projected rear hull edge.</p>"
                  : inset
                    ? "<p>Before is the exact ba59f2a9 After crop. New widens the forward outer plume inward while retaining the previous colours and thin ink. Heading 40 is north/tail-on; 8 is opposite; 24 checks profile contact.</p>"
                    : relocated
                      ? "<p>Before shows shipped field-selected colours with the prior root and housing restore. After shows the new flight roots, blue plume and thinner ink. Heading 8 is nose-on; 24 is profile; 40 is tail-on.</p>"
                      : alternate
                        ? "<p>Both columns use be98 rear housing and keyline geometry. Before uses the shipped field-selected outer and core colours; After swaps roles and darkens the outer. Values are shown outer first, then core.</p>"
                        : "<p>Outer and core values are shown in that order. Full before crops reuse the 797c0eac2 sheet; the mid-speed before uses its same recipe.</p>") +
      "<table><thead><tr><th>Source</th><th>Range (f = 0 → 1)</th><th>60%</th><th>100%</th></tr></thead><tbody>" +
      Object.entries(palettesForReview)
        .map(([key, [level]]) => {
          const label = {
            priorMockAndProductionPhantom: "Shipped Phantom / prior mock on both fields",
            productionSunflower: "Shipped Sunflower override",
            proposedAllFields: "Proposed shared palette",
            sunflowerBefore: profileSeam
              ? spacing
                ? "77fb19b9"
                : "bca70eaf"
              : inset
                ? "ba59f2a9"
                : "Sunflower · shipped colours",
            sunflowerAfter: profileSeam
              ? spacing
                ? "Orientation and spacing mock"
                : "Profile seam mock"
              : inset
                ? "New inset mock"
                : "Sunflower · role swap",
            phantomBefore: "Phantom · shipped colours",
            phantomAfter: "Phantom · role swap",
          }[key];
          return (
            "<tr><th>" +
            label +
            "</th><td>" +
            [level.outer, level.core].map((pair) => pair.map(swatch).join(" → ")).join("<br>") +
            "</td>" +
            comparison.speeds
              .map(
                (speed) =>
                  "<td>" +
                  [level.outer, level.core]
                    .map((pair) => swatch(plumeColor(pair, speed)))
                    .join("<br>") +
                  "</td>",
              )
              .join("") +
            "</tr>"
          );
        })
        .join("") +
      "</tbody></table>"
    : "";
  const labels = results.map(({ mode, dpr }) => {
    const image = mode + "-" + dpr + "x.png";
    return (
      "<figure><figcaption>" +
      mode +
      " · " +
      dpr +
      '×</figcaption><img src="' +
      image +
      '" alt="' +
      mode +
      " plumes at " +
      dpr +
      (revision
        ? '×, before and after on Sunflower and Phantom"></figure>'
        : '×, eight headings on six fields"></figure>')
    );
  });
  await writeFile(
    resolve(output, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Ada flight keyline</title>' +
      "<style>body{background:#191724;color:#f3efe7;font:16px system-ui;margin:24px}" +
      "figure{margin:22px 0;overflow:auto}img{display:block;margin-top:8px}th,td{text-align:left;padding:4px 12px}</style>" +
      "<h1>Ada flight keyline</h1><p>Classic paint, Engine 1, full-strength exhaust. " +
      "Each image uses its native browser pixels.</p>" +
      paletteTable +
      labels.join("\n") +
      (tailEdge
        ? '<figure><figcaption>Tail detail at 4×</figcaption><img src="tail-detail-4x.png" alt="Mirrored profile tail edge comparison"></figure>'
        : "") +
      "</html>\n",
  );
  await writeFile(
    resolve(output, "measurements.json"),
    JSON.stringify(
      {
        backgrounds,
        growth,
        ink: "#" + ink.toString(16),
        threshold: KEYLINE_ALPHA,
        ...(revision ? { palette: palettesForReview } : {}),
        ...(inset
          ? { outerHalfWidth: insetWidth, beforeOuterHalfWidth: 4.2, inkGrowthLogical: 0.25 }
          : {}),
        ...(rounded ? { roundedOptions } : {}),
        ...(longer ? { extension: { endOnExtra, exponent: 4, fixedCap, profileExtra: 0 } } : {}),
        ...(spacing && !rounded
          ? {
              orientation: {
                outerHalfWidthEndOn: 5.45,
                outerHalfWidthProfile: 4.25,
                previousOuterHalfWidth: insetWidth,
                endOnRoot: [13.6, 20.5, 1],
                profileOverlap: 0.18,
              },
            }
          : {}),
        ...(relocated && !spacing
          ? {
              roots: headings.map((heading) => ({
                heading,
                mouths: [-1, 1].map((sign) => {
                  const root = [sign * rootPosition[0], rootPosition[1], rootPosition[2]];
                  const tip = sign < 0 ? shipVertices().tipL : shipVertices().tipR;
                  const [x, y, z] = rotate(SHIP_HEADINGS, heading, root);
                  const anchor = projectRoot(heading, root);
                  const projectedTip = projectRoot(heading, tip);
                  const insetAt = (width) => {
                    const mouth = forwardJetMouthGeometry(48, { yaw: heading })[sign < 0 ? 0 : 1];
                    return (
                      ((Math.abs(anchor[0] - projectedTip[0]) - Math.abs(mouth.half[0]) * width) *
                        42) /
                      96
                    );
                  };
                  return {
                    sign,
                    root,
                    priorRoot: plumeRoot(sign),
                    tip,
                    cameraDepth: x + y + z,
                    anchor,
                    projectedTip,
                    ...(inset && heading !== 24
                      ? {
                          outerRootInsetLogical: insetAt(insetWidth * 0.85),
                          shoulderInsetLogical: insetAt(insetWidth),
                          outerRootInsetIncludingInkLogical: insetAt(insetWidth * 0.85) - 0.25,
                          shoulderInsetIncludingInkLogical: insetAt(insetWidth) - 0.25,
                        }
                      : {}),
                  };
                }),
              })),
            }
          : {}),
        results,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    tailEdge
      ? "Checked one authored tail edge, unchanged exterior alpha, wing/tail fill, midpoint contact and frozen controls."
      : tailFix
        ? "Checked upper-plume attribution, tail restoration, unchanged midpoint contact and all 08fc controls."
        : longer
          ? "Rendered 40 end-on comparison and profile control crops. Both profile variants match bcfbe3a7."
          : rounded
            ? "Rendered 32 rounded-profile crops. Matched all Before and end-on reference crops to their frozen sheets."
            : spacing
              ? "Rendered 32 orientation-spacing crops and matched every Before crop to 77fb19b9."
              : profileSeam
                ? "Rendered 32 profile-seam crops, matched frozen bca Before cells and checked end-on controls."
                : inset
                  ? "Rendered 24 inset-jet cells and matched every Before crop to ba59f2a9."
                  : relocated
                    ? "Rendered 96 outboard-root comparison cells and checked combined silhouettes."
                    : alternate
                      ? "Rendered 64 field-selected comparison cells with identical before/after alpha masks."
                      : revision
                        ? "Rendered 64 paired comparison cells and verified the full-strength before pixels against 797c0eac2."
                        : "Rendered 288 crop cells from 48 transparent foregrounds and verified browser keyline and field composition.",
  );
} finally {
  await browser.close();
}
