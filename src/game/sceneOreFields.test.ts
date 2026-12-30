import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { expect, it, vi } from "vitest";

import {
  backdropTint,
  dressField,
  type DressingRock,
  dustPart,
  ORE_FIELD_DEPTH,
  readBackdropRules,
  readGalaxyBackdrop,
  readOreDust,
} from "../art/index.ts";
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { ORE_FIELD_DRESSING } from "../data/oreFieldLayouts.ts";
import { SCREEN } from "../data/screen.ts";
import { oreFieldClear } from "../model/flight/index.ts";
import { generateChunks } from "../model/flight/worldGeneration.ts";
import { GameModel } from "../model/game/index.ts";
import { oreFieldOfRock, worldOreFieldsNear } from "../model/index.ts";
import { flightWorldContext } from "../model/world/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { supportEntropy } from "../testing/launch.ts";
import { CORE_MANIFEST, GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { drawOreFields, hideOreFields, newOreFieldScenery } from "./sceneOreFields.ts";

vi.mock("phaser", () => ({ TintModes: { FILL: 1 } }));
vi.mock("./sceneAssets.ts", () => ({ filterTexture: () => {}, rockTexture: () => true }));

const { links } = GALAXY_MANIFESTS.get(2)!;
const DUST = readOreDust(publicJson(links.oreDust!))!;
const RULES = readBackdropRules(publicJson(CORE_MANIFEST.backdropLayers as string))!;
const BACKDROP = readGalaxyBackdrop(publicJson(links.backdrop!))!;
const WIDE = { bottom: 1e4, left: -1e4, right: 1e4, top: -1e4 };

function launch() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const fields = worldOreFieldsNear(flightWorldContext(flight), 2, 40000, flight.player);
  return { fields, flight, model };
}

/** Ada parked at an open field's centre, with nothing but its rocks about her. */
function atField() {
  const { fields, flight, model } = launch();
  const field = fields.find((at) => oreFieldClear(at, flight))!;
  flight.player = { x: field.x, y: field.y };
  exploreAround(model.state.progress[2], [flight.player]);
  generateChunks(CONTENT, field, flight);
  flight.objects = flight.objects.filter((object) => oreFieldOfRock(object) === field.id);
  expect(flight.objects.length).toBeGreaterThan(0);
  return { flight };
}

interface Drawn {
  alpha: number;
  depth: number;
  destroyed: boolean;
  indicesOrdered: ArrayLike<number>;
  tint: number;
  tintMode: number;
  visible: boolean;
  x: number;
  y: number;
}

function fixture() {
  const images: Drawn[] = [];
  const meshes: Drawn[] = [];
  const make = (made: Drawn[]) => () => {
    const drawn: Drawn = {
      alpha: 1,
      depth: 0,
      destroyed: false,
      indicesOrdered: [],
      tint: 0xffffff,
      tintMode: 0,
      visible: true,
      x: 0,
      y: 0,
    };
    const set = (name: keyof Drawn) => (value: never) => Object.assign(drawn, { [name]: value });
    Object.assign(drawn, {
      destroy: () => (drawn.destroyed = true),
      setAlpha: set("alpha"),
      setDepth: set("depth"),
      setDisplaySize: () => drawn,
      setOrigin: () => drawn,
      setPosition: (x: number, y: number) => Object.assign(drawn, { x, y }),
      setTint: set("tint"),
      setTintMode: set("tintMode"),
      setUseOrderedIndices: () => drawn,
      setVertexRoundMode: () => drawn,
      setVisible: set("visible"),
    });
    made.push(drawn);
    return drawn;
  };
  const scene = {
    add: { image: make(images), mesh2d: make(meshes) },
    asteroidArt: ASTEROID_ART,
    backdropRules: RULES,
    cache: { json: { exists: () => true, get: () => publicJson(links.oreDust!) } },
    // A view that holds the whole field.
    cameras: {
      main: {
        height: SCREEN.height * 4,
        scrollX: -SCREEN.width * 1.5,
        scrollY: -SCREEN.height * 1.5,
        width: SCREEN.width * 4,
        zoom: 1,
      },
    },
    galaxyBackdrops: new Map([[2, BACKDROP]]),
    oreFields: newOreFieldScenery(),
    reducedMotion: false,
    scale: { zoom: 1 },
    textures: { exists: () => true },
  } as unknown as Parameters<typeof drawOreFields>[0];
  const draw = (flight: Parameters<typeof drawOreFields>[1]) => {
    hideOreFields(scene);
    drawOreFields(scene, flight);
  };
  /** The specks the last draw listed: empty quads fill up the list with one corner repeated. */
  const specks = () => {
    const mesh = meshes.at(-1);
    if (!mesh?.visible) {
      return 0;
    }
    let count = 0;
    for (let at = 0; at < mesh.indicesOrdered.length; at += 8) {
      count += mesh.indicesOrdered[at] === mesh.indicesOrdered[at + 1] ? 0 : 1;
    }
    return count;
  };
  return { draw, images, meshes, scene, specks };
}

it("dresses a field the same way on every visit, from its id and the world's seed", () => {
  const { fields } = launch();
  const [one, two] = fields;
  const dress = (seed: number, field = one!) =>
    dressField(ASTEROID_ART, ORE_FIELD_DRESSING, seed, field.id);
  expect(dress(9)).toEqual(dress(9));
  expect(dress(9)).not.toEqual(dress(10));
  expect(dress(9)).not.toEqual(dress(9, two));
});

it("places 12 to 18 scenery rocks within 600 of every field's centre", () => {
  const { fields } = launch();
  const world = ({ x, y }: DressingRock) => Math.hypot(x / 2 + y, y - x / 2);
  for (const { id } of fields) {
    const rocks = dressField(ASTEROID_ART, ORE_FIELD_DRESSING, 9, id);
    expect(rocks.length).toBeGreaterThanOrEqual(12);
    expect(rocks.length).toBeLessThanOrEqual(18);
    expect(Math.max(...rocks.map(world))).toBeLessThanOrEqual(600 + 1e-6);
  }
  expect(fields.length).toBeGreaterThan(100);
});

it("clears the specks in the order of their phase, and lights none in reduced motion", () => {
  const part = dustPart(DUST, 1);
  const list = (clearing: number, seconds: number | null) => {
    const changed = part.fill({ ...WIDE, clearing, seconds });
    return { changed, quads: part.quads };
  };
  expect(list(-1, null)).toEqual({ changed: 0, quads: DUST.specks.length });
  for (const clearing of [0.5, 1, 1.5]) {
    const left = DUST.specks.filter(({ phase }) => phase * DUST.clearSeconds > clearing).length;
    expect(list(clearing, null).quads).toBe(left);
  }
  expect(list(DUST.clearSeconds, null).quads).toBe(0);

  const lit = (seconds: number) =>
    DUST.specks.map(({ phase }) => (seconds / DUST.glint.seconds + phase) % 1 < DUST.glint.lit);
  expect(list(-1, 5).changed).toBe(lit(5).filter(Boolean).length);
  // The same moment repaints nothing, and a later one only the specks that changed.
  expect(list(-1, 5).changed).toBe(0);
  const later = lit(5.1);
  expect(list(-1, 5.1).changed).toBe(lit(5).filter((was, index) => was !== later[index]).length);
});

it("draws opaque rocks and dust round a field in view, and moves them without making more", () => {
  const { flight } = atField();
  const { draw, images, meshes, scene, specks } = fixture();
  draw(flight);
  expect(specks()).toBe(DUST.specks.length);
  expect(meshes).toHaveLength(1);
  expect(meshes[0]).toMatchObject({ alpha: 1, depth: ORE_FIELD_DEPTH.dust });
  // No scenery rock lies in front of play.
  expect(images.every(({ depth }) => depth < 0)).toBe(true);
  expect(images.length).toBeGreaterThanOrEqual(24);
  for (let index = 0; index < images.length; index += 2) {
    // Under each muted rock lies its solid silhouette, made first at the same depth and place.
    const [fill, top] = [images[index]!, images[index + 1]!];
    expect(fill).toMatchObject({ alpha: 1, tint: hexColour(BACKDROP.background), tintMode: 1 });
    expect(top).toMatchObject({
      alpha: RULES.rocks.value,
      depth: fill.depth,
      tint: hexColour(backdropTint(ASTEROID_ART, 2).backdropLit),
      x: fill.x,
      y: fill.y,
    });
  }
  const made = images.length;
  const { x, y } = images[0]!;
  flight.player.x += 10;
  draw(flight);
  expect(images).toHaveLength(made);
  expect([images[0]!.x, images[0]!.y]).toEqual([x - 10, y - 5]);

  flight.player.x += 9000;
  draw(flight);
  expect([...images.slice(0, made), meshes[0]!].every(({ destroyed }) => destroyed)).toBe(true);
  expect(scene.oreFields.flight).toBe(flight);
});

it("clears the dust when the last rock goes, keeps the rocks, and brings it back with them", () => {
  const { flight } = atField();
  const { draw, images, specks } = fixture();
  const { objects } = flight;
  flight.objects = objects.slice(0, 1);
  draw(flight);
  flight.time += 30;
  draw(flight);
  expect(specks()).toBe(DUST.specks.length);

  flight.objects = [];
  draw(flight);
  flight.time += DUST.clearSeconds / 2;
  draw(flight);
  const half = DUST.specks.filter(({ phase }) => phase > 0.5).length;
  expect(Math.abs(specks() - half)).toBeLessThanOrEqual(DUST.specks.length / 50);
  flight.time += DUST.clearSeconds / 2;
  draw(flight);
  expect(specks()).toBe(0);
  expect(images.every(({ visible }) => visible)).toBe(true);

  // Mined out before it came near, it never shows dust.
  const later = fixture();
  later.draw(flight);
  expect(later.specks()).toBe(0);

  flight.objects = objects;
  draw(flight);
  expect(specks()).toBe(DUST.specks.length);
});
