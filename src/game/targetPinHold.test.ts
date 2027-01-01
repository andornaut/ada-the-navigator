import { describe, expect, it, vi } from "vitest";

import {
  composedArchetypes,
  craftArt,
  enemyArt,
  type EnemyFrame,
  enemyFrameSets,
  enemyHardpointsPath,
  GALAXY_FAMILIES,
  HOLODISK_FRAMES,
  keylineWidth,
  LIGHT_FIELD,
  readLoopArt,
  readSidecars,
  readStrandedCraft,
  readWhaleArt,
  storyCraftSets,
  type TowFrame,
} from "../art/index.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { GALAXY_ID } from "../data/galaxies.ts";
import { JOB_POOL } from "../data/jobs.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { createEnemy } from "../model/ai/index.ts";
import { ART_MANIFEST, CORE_MANIFEST, GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { sheetTops } from "../testing/sheetTops.ts";
import { drawAndromeda } from "./sceneAndromeda.ts";
import { familyArt } from "./sceneAssets.ts";
import { drawEnemySprite, type EnemiesContext } from "./sceneEnemies.ts";
import { drawDestination, drawGuidedCalf, drawWhale, type ObjectsContext } from "./sceneObjects.ts";
import type { Asset } from "./sceneShared.ts";
import { beginPoiArtFrame, poiArtTops } from "./sceneTargetMarkers.ts";
import { drawLandmarkLayer, drawTow, type WorldContext } from "./sceneWorld.ts";

vi.mock("phaser", () => ({
  GameObjects: { Image: class {} },
  Loader: { Events: {} },
  Math: {},
  ScaleModes: { LINEAR: 1, NEAREST: 0 },
  Scenes: { Events: {} },
  Textures: {},
  TintModes: { FILL: 1 },
}));
vi.mock("./chrome/index.ts", () => ({ createUseCallout: vi.fn() }));

const assets = ART_MANIFEST.assets as unknown as Asset[];
const byId = new Map(ART_MANIFEST.assets.map((asset) => [asset.id, asset]));
const sheets = new Map<string, Map<string, number>>();
/** A frame's own highest ink, measured from Art's sheet, as a fraction of its height. */
function ink(id: string): number {
  const { path, svgSheetMember } = byId.get(id)!;
  if (!sheets.has(path)) {
    sheets.set(path, sheetTops(path));
  }
  return sheets.get(path)!.get((svgSheetMember as string | undefined) ?? id)!;
}

class Sprite {
  alpha = 1;
  displayHeight = 0;
  frame = { cutHeight: 1000, cutWidth: 1000, name: "", texture: { key: "" } };
  originY = 0;
  rotation = 0;
  visible = true;
  y = 0;
  setDisplaySize(_width: number, height: number) {
    this.displayHeight = height;
    return this;
  }
  setOrigin(_x: number, y = _x) {
    this.originY = y;
    return this;
  }
  setPosition(_x: number, y: number) {
    this.y = y;
    return this;
  }
  setTexture(key: string) {
    this.frame.texture.key = key;
    return this;
  }
  /** The drawn frame's own highest ink on screen. */
  get inkTop(): number {
    return this.y + (ink(this.frame.texture.key) - this.originY) * this.displayHeight;
  }
}
for (const method of [
  "clearTint",
  "setAlpha",
  "setDepth",
  "setRotation",
  "setTint",
  "setVisible",
]) {
  Object.assign(Sprite.prototype, {
    [method]() {
      return this;
    },
  });
}

// Every galaxy's craft and enemies, as the scene reads them once their art has loaded.
const coral = [
  readSidecars(CORE_MANIFEST.sidecars)!,
  ...[...GALAXY_MANIFESTS.values()].flatMap(({ sidecars }) => sidecars ?? []),
];
const coralHardpoints = (archetype: string) =>
  coral.flatMap((sidecars) => enemyHardpointsPath(sidecars, archetype) ?? [])[0];
const parts = composedArchetypes(assets);
const enemies = assets as unknown as EnemyFrame[];
const json = (path: string | undefined) => (path === undefined ? undefined : publicJson(path));
const coralArt = enemyArt(
  () => undefined,
  (archetype) => json(coralHardpoints(archetype)),
  parts,
  enemies,
  enemyFrameSets(enemies),
);
const familyArts = new Map(
  GALAXY_FAMILIES.map(({ family, galaxy, prefix, wired }) => {
    const own = [...GALAXY_MANIFESTS].find(([id]) => GALAXY_ID[id] === galaxy)![1];
    const frames = enemies.filter((asset) => (asset as { family?: string }).family === family);
    const art = enemyArt(
      () => undefined,
      (archetype) => json(own.sidecars && enemyHardpointsPath(own.sidecars, archetype)),
      composedArchetypes(frames),
      frames,
      enemyFrameSets(frames, prefix),
      prefix,
      family,
    );
    return [family, new Map([...art].filter(([archetype]) => wired.has(archetype)))] as const;
  }),
);

function fixture(galaxy: GalaxyNumber, light = false) {
  const flight = { galaxy, player: { x: 300, y: 0 }, velocity: { x: 0, y: 0 } };
  const model = {
    calfAway: false,
    guidedCalf: null as { velocity: Vec; x: number; y: number } | null,
    state: { docked: false, flight, progress: { [galaxy]: {} } },
  };
  const towSprite = new Sprite();
  return {
    add: { image: (_x: number, _y: number, key: string) => new Sprite().setTexture(key) },
    calfHeading: 0,
    craftArt: craftArt(() => undefined, storyCraftSets([], assets)),
    craftJets: new Map(),
    craftJetsDrawn: new Set(),
    enemyArt: coralArt,
    enemyJets: {},
    enemySprites: new Map<string, Sprite>(),
    familyArts,
    frameTops: {
      get: (key: string) => {
        const id = key.slice(0, key.indexOf("#"));
        return byId.has(id) ? ink(id) : undefined;
      },
    },
    hitFlashes: { observe: () => false },
    holodiskArt: readLoopArt(assets, "holodisk", HOLODISK_FRAMES),
    keyed: [],
    landmarkSprites: new Map<string, Sprite>(),
    landmarksDrawn: new Set(),
    light,
    model,
    outpostArt: new Map(),
    project: ({ x, y }: Vec): Vec => ({ x: x - y, y: (x + y) / 2 }),
    reducedMotion: false,
    strandedCraft: new Map(
      [...GALAXY_MANIFESTS].map(([id, own]) => [
        id,
        readStrandedCraft(publicJson(own.tow!), own.assets as unknown as readonly TowFrame[]),
      ]),
    ),
    textures: { exists: () => true },
    time: { now: 0 },
    towSprite,
    warpCover: true,
    whaleArt: readWhaleArt(publicJson(ART_MANIFEST.whales), assets),
  };
}
type Scene = ReturnType<typeof fixture>;

/** The pin's height above the target's projected position, for one drawn frame. */
function height(scene: Scene, id: string, at: Vec, draw: () => void): number {
  const flight = scene.model.state.flight;
  scene.enemySprites.clear();
  beginPoiArtFrame(scene, flight);
  draw();
  return scene.project(at).y - poiArtTops(scene, flight, [id])!.get(id)!;
}

/**
 * Draws each pose at two places. The height must stay the same over every pose, first frame
 * included, and move with the target; no drawn frame may reach above it. Returns the least room
 * between the pin's anchor and the art, and how far the art itself moves.
 */
function held(
  scene: Scene,
  id: string,
  poses: readonly (() => void)[],
  draw: (at: Vec) => void,
  sprites = () => [...scene.enemySprites.values()],
) {
  const heights: number[] = [];
  const arts: number[] = [];
  for (const pose of poses) {
    pose();
    for (const at of [
      { x: 40, y: 20 },
      { x: -13.25, y: 71.5 },
    ]) {
      heights.push(height(scene, id, at, () => draw(at)));
      arts.push(scene.project(at).y - Math.min(...sprites().map(({ inkTop }) => inkTop)));
    }
  }
  for (const value of heights) {
    expect(value).toBeCloseTo(heights[0]!, 9);
  }
  return {
    moves: Math.max(...arts) - Math.min(...arts),
    room: heights[0]! - Math.max(...arts),
  };
}

const times = (scene: Scene, step: number) =>
  Array.from({ length: 200 }, (_, index) => () => {
    scene.time.now = index * step;
  });
const turns = Array.from({ length: 64 }, (_, index) => {
  const angle = (index * Math.PI) / 32;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

describe("a target's pin height while its art animates", () => {
  it.each(["whale", "family"])("holds over the %s's idle loop", (id) => {
    const scene = fixture(3);
    const result = held(scene, id, times(scene, 37), (at) =>
      drawDestination(
        scene as unknown as ObjectsContext,
        { ...at, hp: 1, id, kind: "destination", radius: 20 },
        scene.project(at),
        20,
      ),
    );
    expect(result.moves).toBeGreaterThan(5);
    expect(result.room).toBeGreaterThanOrEqual(0);
    expect(result.room).toBeLessThan(0.1);
  });

  it("holds over the guided calf's swim in every heading and its rest", () => {
    const scene = fixture(3);
    const poses = turns.flatMap((turn, index) =>
      [0, 60].map((speed) => () => {
        scene.time.now = index * 90;
        scene.model.guidedCalf = {
          velocity: { x: turn.x * speed, y: turn.y * speed },
          x: 0,
          y: 0,
        };
      }),
    );
    const result = held(scene, "activity:calf", poses, (at) => {
      Object.assign(scene.model.guidedCalf!, at);
      drawGuidedCalf(scene as unknown as ObjectsContext);
    });
    expect(result.moves).toBeGreaterThan(5);
    expect(result.room).toBeGreaterThanOrEqual(0);
  });

  it("holds over the holodisk's turn", () => {
    const scene = fixture(2);
    const id = "holodisk";
    const result = held(scene, id, times(scene, 41), (at) =>
      drawDestination(
        scene as unknown as ObjectsContext,
        { ...at, hp: 1, id, kind: "destination", radius: 20 },
        scene.project(at),
        20,
      ),
    );
    expect(result.room).toBeGreaterThanOrEqual(0);
  });

  it("holds over the eddy's loop", () => {
    const scene = fixture(3);
    let frame = "a";
    const id = "landmark:3:1";
    const result = held(
      scene,
      id,
      ["a", "b", "c", "d"].map((next) => () => {
        frame = next;
      }),
      (at) =>
        drawLandmarkLayer(
          scene as unknown as WorldContext,
          id,
          byId.get(`landmark-eddy-${frame}`) as never,
          scene.project(at),
          0,
          {},
        ),
      () => [...scene.landmarkSprites.values()],
    );
    expect(result.moves).toBeGreaterThan(5);
    expect(result.room).toBeGreaterThanOrEqual(0);
  });

  it.each([
    [4, "elderLoom"],
    [5, "pip"],
  ] as const)("holds in galaxy %i while %s turns to face Ada", (galaxy, id) => {
    const scene = fixture(galaxy);
    let turn = turns[0]!;
    const result = held(
      scene,
      id,
      turns.map((next) => () => {
        turn = next;
      }),
      (at) => {
        const object = { ...at, hp: 1, id, kind: "destination", radius: 20 } as const;
        scene.model.state.flight.player = { x: at.x + 200 * turn.x, y: at.y + 200 * turn.y };
        if (!drawAndromeda(scene as unknown as ObjectsContext, object)) {
          drawDestination(scene as unknown as ObjectsContext, object, scene.project(at), 20);
        }
      },
    );
    expect(result.moves).toBeGreaterThan(1);
    expect(result.room).toBeGreaterThanOrEqual(0);
  });

  it.each(
    [...GALAXY_MANIFESTS.keys()].flatMap((galaxy) =>
      JOB_POOL[galaxy]!.craft.map((item) => [galaxy, item] as const),
    ),
  )("holds in galaxy %i over the stranded %s's headings and blink", (galaxy, item) => {
    const scene = fixture(galaxy);
    const id = "job:craft";
    let turn = turns[0]!;
    const result = held(
      scene,
      id,
      turns.map((next, index) => () => {
        turn = next;
        scene.time.now = index * 170;
      }),
      (at) => {
        scene.model.state.flight.player = { x: at.x + 200 * turn.x, y: at.y + 200 * turn.y };
        drawTow(scene as unknown as WorldContext, { ...at, id, item }, false);
      },
      () => [scene.towSprite],
    );
    expect(result.room).toBeGreaterThanOrEqual(-1e-9);
  });

  it("adds the light field's keyline to the held height", () => {
    const at = { x: 0, y: 0 };
    const [dark, light] = [false, true].map((field) => {
      const scene = fixture(3, field);
      return height(scene, "whale", at, () =>
        drawWhale(scene as unknown as ObjectsContext, "whale", "whale", at),
      );
    });
    expect(light! - dark!).toBeCloseTo(keylineWidth(LIGHT_FIELD, "whale"), 9);
  });
});

// The platform and the hostile station are drawn in some galaxies only.
const PLACED: Partial<Record<EnemyActorKind, readonly GalaxyNumber[]>> = {
  hostileStation: [2, 5, 6],
  platform: [2, 4, 6],
};
// Galaxies 3 and 6 draw galaxy 1's craft but for their own heavies.
const OWN_HEAVIES: Partial<Record<GalaxyNumber, readonly EnemyActorKind[]>> = {
  3: ["capital", "frigate"],
  6: ["capital"],
};
const ENEMIES = [...GALAXY_MANIFESTS.keys()].flatMap((galaxy) =>
  ([...Object.keys(enemyCatalog), "hostileStation"] as EnemyActorKind[])
    .filter((archetype) => PLACED[archetype]?.includes(galaxy) ?? true)
    .filter((archetype) => OWN_HEAVIES[galaxy]?.includes(archetype) ?? true)
    .map((archetype): [GalaxyNumber, EnemyActorKind, string] => [
      galaxy,
      archetype,
      `enemy:${archetype}`,
    ])
    .concat(galaxy === 6 ? [[6, "capital", PHANTOM_FLAGSHIP]] : []),
);

describe("an enemy's pin height while its hull turns and its turrets aim", () => {
  it.each(ENEMIES)("holds in galaxy %i for the %s %s", (galaxy, archetype, id) => {
    const scene = fixture(galaxy);
    const key = id === PHANTOM_FLAGSHIP ? "archie" : archetype;
    const art = familyArt(scene as never, key, id);
    expect(art).toBeDefined();
    const enemy = createEnemy(
      enemyActorDefinition(galaxy, archetype, id),
      { archetype, id, packId: null, phase: 0 },
      { x: 0, y: 0 },
    );
    const stationary = enemyActorDefinition(galaxy, archetype, id).behaviour.kind === "stationary";
    const poses = turns.flatMap((facing, heading) =>
      turns
        .filter((_, index) => index % 4 === heading % 4)
        .map((aim, index) => () => {
          enemy.facing = stationary ? turns[20]! : facing;
          enemy.aim = aim;
          for (const part of enemy.hardpoints) {
            part.aim = aim;
            part.hp = index % 5 === 4 ? 0 : 1;
          }
        }),
    );
    const result = held(scene, id, poses, (at) =>
      drawEnemySprite(
        scene as unknown as EnemiesContext,
        art as never,
        scene.project(at),
        id,
        enemy,
      ),
    );
    // The outline follows the ink to a tenth of a px, but leaves out the retaliator's turret, which
    // rises 1.3 px into the pin's 4 px gap.
    expect(result.room).toBeGreaterThan(archetype === "retaliator" ? -1.3 : -0.1);
    expect(result.room).toBeLessThan(0.1);
  });
});
