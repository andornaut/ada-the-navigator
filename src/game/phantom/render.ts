import jumpData from "../../../public/art/quantum-jump.json" with { type: "json" };
import {
  enemyJetTriangles,
  finaleAllyCraft,
  jumpStepAt,
  partKey,
  PHANTOM_ALLIES_ART,
  type PhantomAllyArt,
  playDepth,
  readPhantomAllyArt,
  readQuantumJump,
  selectEnemyFrame,
} from "../../art/index.ts";
import { CONTENT } from "../../data/content.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { projectAllyId } from "../../data/projectAllies.ts";
import { galaxyProjects } from "../../data/projects.ts";
import type { Vec } from "../../data/types.ts";
import { headingIndex } from "../../lib/index.ts";
import { projectFunded, type SpaceObject } from "../../model/index.ts";
import {
  activePhantomSong,
  allyWing,
  type PhantomAlly,
  type PhantomAllySpec,
  phantomSongSpeed,
  phantomWhaleKind,
  whaleAlly,
} from "../../model/phantom/allies/index.ts";
import type { PhantomDeparture } from "../../model/phantom/index.ts";
import { borrowCraft, familyArt, loadEnemyParts, whaleTexture } from "../sceneAssets.ts";
import { drawEnemySprite } from "../sceneEnemies.ts";
import { drawCraftJets, keylineSprite } from "../sceneHud.ts";
import { drawOutpost, drawWhale, type ObjectsContext } from "../sceneObjects.ts";
import type { Asset } from "../sceneShared.ts";
import { objectSprite } from "../sceneSprites.ts";
import {
  allyJumpDuration,
  type AllyPresentation,
  allyPresentation,
  drawStretchedAlly,
  paintAllyJump,
} from "./allyJump.ts";
import { drawPhantomBlockades } from "./blockades.ts";
import { drawPhantomSong } from "./song.ts";
const jump = readQuantumJump(jumpData)!;
const allyArt = new WeakMap<object, PhantomAllyArt | undefined>();
function readAllyArt(scene: ObjectsContext): PhantomAllyArt | undefined {
  const value: unknown = scene.cache.json.get(PHANTOM_ALLIES_ART);
  if (!value || typeof value !== "object") {
    return undefined;
  }
  if (!allyArt.has(value)) {
    allyArt.set(value, readPhantomAllyArt(value));
  }
  return allyArt.get(value);
}

/** What each scene has asked for: a galaxy's funded allies, or all of them. */
const alliesAsked = new WeakMap<object, { readonly all: boolean; readonly progress: object }>();

/** Requests the still frame of every heading of a whale ally, and returns whether it can. */
function loadWhaleAlly(scene: ObjectsContext, id: string): boolean {
  const whale = scene.whaleArt?.kinds.get(phantomWhaleKind({ id }));
  for (const [frame] of whale?.frames ?? []) {
    whaleTexture(scene, frame!);
  }
  return whale !== undefined;
}

/** Loads Marlo ahead of the finale, which he always joins; Phantom's other craft load with it. */
function loadMarlo(scene: ObjectsContext, progress: { readonly questComplete: boolean }): void {
  if (
    !progress.questComplete &&
    alliesAsked.get(scene)?.progress !== progress &&
    loadWhaleAlly(scene, "marlo")
  ) {
    alliesAsked.set(scene, { all: true, progress });
  }
}

/**
 * Loads the art of the project allies who can fly with Ada in the flight's galaxy: those whose
 * projects are funded and, while she is docked, those she could fund there. It waits for the
 * galaxy's own art, unless one already flies with her.
 */
export function loadProjectAllies(scene: ObjectsContext): void {
  const { docked, flight, progress } = scene.model.state;
  if (!flight || (!flight.allyVisit && scene.load.isLoading())) {
    return;
  }
  const { galaxy } = flight;
  if (galaxy === 6) {
    loadMarlo(scene, progress[6]);
    return;
  }
  const all = docked !== null;
  const asked = alliesAsked.get(scene);
  if (asked?.progress === progress[galaxy] && (asked.all || !all)) {
    return;
  }
  const art = readAllyArt(scene);
  if (!art) {
    return;
  }
  let complete = true;
  for (const project of galaxyProjects(galaxy)) {
    if (!all && !projectFunded(project, progress[galaxy])) {
      continue;
    }
    const id = projectAllyId(galaxy, project.id);
    if (whaleAlly(id)) {
      complete = loadWhaleAlly(scene, id) && complete;
      continue;
    }
    const craft = finaleAllyCraft(art, { galaxy, id });
    if (craft) {
      complete = borrowCraft(scene, craft) && complete;
    }
  }
  if (complete) {
    alliesAsked.set(scene, { all, progress: progress[galaxy] });
  }
}

/** Friendly frames remain in their authored species and retain their published craft ids. */
export function phantomAllyCraft(ally: Pick<PhantomAllySpec, "galaxy" | "id">): string | undefined {
  if (ally.id === "reed" || ally.id === "project:4:channelLights") {
    return "glider";
  }
  if (ally.id === "pip" || ally.id === "project:5:courierSchool") {
    return "pip";
  }
  if (ally.id === "mica" || ally.id === "project:2:dockingBay") {
    return "miner";
  }
  return undefined;
}
/** Both dock states use the same authored frame geometry and pivot. */
function phantomSettlementVariant(id: string): string | undefined {
  const index = PHANTOM_DESTINATIONS.findIndex((known) => known === id);
  return ["homes", "harbour", "signal"][index];
}
export function drawPhantomSettlement(scene: ObjectsContext, object: SpaceObject): boolean {
  const variant = phantomSettlementVariant(object.id);
  if (!variant || scene.model.state.flight?.galaxy !== 6) {
    return false;
  }
  const state = scene.model.state.progress[6].questComplete ? "mended" : "cracked";
  const frames = (scene.galaxyManifests.get(6)?.assets ?? [])
    .filter(
      (asset) =>
        asset.outpost === "settlement" &&
        asset.variant === variant &&
        asset.state === state &&
        scene.textures.exists(asset.id),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  if (frames.length !== 2 || !frames[0]?.frameMs) {
    return false;
  }
  drawOutpost(
    scene,
    { frameMs: frames[0].frameMs, frames: [frames[0], frames[1]!] },
    object,
    scene.project(object),
  );
  return true;
}
/** The flagship keeps its own hull and hardpoint artwork, including the lit post-story hulk. */
export function drawPhantomFlagship(scene: ObjectsContext, object: SpaceObject): boolean {
  if (object.id !== PHANTOM_FLAGSHIP || !object.enemy) {
    return false;
  }
  loadEnemyParts(scene, "archie");
  const art = familyArt(scene, "archie");
  if (!art?.parts) {
    return false;
  }
  const view = object.enemy.salvaged
    ? { ...object.enemy, disabled: false, salvaged: false }
    : object.enemy;
  drawEnemySprite(scene, art, scene.project(object), object.id, view);
  return true;
}
function rim(scene: ObjectsContext, center: Vec, radius: number): void {
  const points = Array.from({ length: 49 }, (_, index) =>
    scene.project({
      x: center.x + Math.cos((index * Math.PI) / 24) * radius,
      y: center.y + Math.sin((index * Math.PI) / 24) * radius,
    }),
  );
  scene.ink.lineStyle(1, scene.palette.environmentDetail, 0.25);
  for (let index = 1; index < points.length; index++) {
    scene.ink.lineBetween(
      points[index - 1]!.x,
      points[index - 1]!.y,
      points[index]!.x,
      points[index]!.y,
    );
  }
}
/** Local arrivals reuse the published jump timeline's glow and star sheets. */
function drawAllyJump(scene: ObjectsContext, id: string, age: number, point: Vec): void {
  const phase = jumpStepAt(jump, age * 1000);
  if (!phase) {
    return;
  }
  const glow = scene.reducedMotion ? "low" : phase.step.glow;
  for (const [texture, name] of [
    ["quantum-jump-glow", glow],
    ["quantum-jump-star", !scene.reducedMotion && phase.step.star ? "jump" : undefined],
  ] as const) {
    if (!name || !scene.textures.exists(texture)) {
      continue;
    }
    const asset = scene.manifest.assets.find((asset) => asset.id === texture);
    const frame = asset?.frames?.[name];
    if (frame === undefined) {
      continue;
    }
    objectSprite(scene, partKey(id, `jump:${texture}`), texture, frame)
      .setPosition(point.x, point.y)
      .setDisplaySize(asset!.displayWidth!, asset!.displayHeight!)
      .setDepth(playDepth(point.y) + 0.00001);
  }
}
const questAllies = { clover: 1, marlo: 3, mica: 2, pip: 5, reed: 4 } as const;
function departureGalaxy(id: string): PhantomAllySpec["galaxy"] | undefined {
  if (id.startsWith("project:")) {
    const number = Number(id.split(":")[1]);
    return GALAXY_NUMBERS.find((galaxy) => galaxy === number);
  }
  return Object.hasOwn(questAllies, id) ? questAllies[id as keyof typeof questAllies] : undefined;
}

function drawAuthoredDeparture(
  scene: ObjectsContext,
  art: PhantomAllyArt & { jump: NonNullable<PhantomAllyArt["jump"]> },
  depthLimit: number,
  ally: PhantomDeparture,
): void {
  const id = partKey(`phantomAlly:${ally.id}`, "departure");
  const at = scene.project(ally);
  const facing = ally.facing;
  if (!facing) {
    // Older snapshots retain the existing local cue without guessing an absent body heading.
    if (!scene.reducedMotion) {
      drawAllyJump(scene, id, ally.age, at);
    }
    return;
  }
  const view = allyPresentation(scene.reducedMotion, "out", ally.age * 1000, art.jump);
  if (!view) {
    return;
  }
  const depth = Math.min(playDepth(at.y), depthLimit);
  const present = (frame: Asset): boolean => {
    paintAllyJump(scene, art.jump, frame, depth, id, at, view);
    if (view.step?.stretch) {
      drawStretchedAlly(scene, frame, view, { at, depth, facing, id });
    } else {
      objectSprite(scene, id, frame.id)
        .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
        .setOrigin(frame.pivot.x, frame.pivot.y)
        .setPosition(at.x, at.y)
        .setDepth(depth)
        .setAlpha(view.opacity);
    }
    return true;
  };
  if (whaleAlly(ally.id)) {
    drawWhale(scene, phantomWhaleKind(ally), id, ally, {
      heading: headingIndex(16, facing),
      moving: false,
      present,
    });
    return;
  }
  const galaxy = departureGalaxy(ally.id);
  const craft = galaxy === undefined ? undefined : finaleAllyCraft(art, { galaxy, id: ally.id });
  const frames = craft ? scene.craftArt.get(craft) : undefined;
  if (frames) {
    present(selectEnemyFrame(frames, facing));
  }
}

function drawAllyBody(
  scene: ObjectsContext,
  authored: PhantomAllyArt | undefined,
  visual: AllyPresentation,
  depthLimit: number,
  ally: PhantomAlly,
): void {
  const id = `phantomAlly:${ally.id}`;
  const point = scene.project(ally);
  const speed = Math.hypot(ally.velocity.x, ally.velocity.y);
  const depth = Math.min(playDepth(point.y), depthLimit);
  const spriteFor = (key: string, frame: Asset): void => {
    const sprite = objectSprite(scene, key, frame.id)
      .setDisplaySize(frame.displayWidth! * visual.zoom, frame.displayHeight! * visual.zoom)
      .setOrigin(frame.pivot.x, frame.pivot.y)
      .setPosition(point.x, point.y)
      .setDepth(depth)
      .setAlpha(visual.opacity);
    keylineSprite(
      scene,
      ally.behavior === "whale" ? "whale" : "storyCraft",
      key,
      sprite,
      depth - 2e-6,
    );
    if (authored?.jump) {
      paintAllyJump(scene, authored.jump, frame, depth, key, point, visual);
    }
  };
  if (ally.behavior === "whale") {
    const key = partKey(id, "whale");
    drawWhale(scene, phantomWhaleKind(ally), key, ally, {
      heading: headingIndex(16, ally.facing),
      moving: speed > 1,
      present: (frame) => {
        spriteFor(key, frame);
        return true;
      },
    });
  } else {
    const craft = finaleAllyCraft(authored, ally) ?? phantomAllyCraft(ally);
    const art = craft ? scene.craftArt.get(craft) : undefined;
    if (art) {
      const frame = selectEnemyFrame(art, ally.facing);
      spriteFor(id, frame);
      drawCraftJets(
        scene,
        "storyCraft",
        id,
        point,
        depth,
        enemyJetTriangles(art, frame, Math.min(1, speed / CONTENT.tuning.physics.maxSpeed)),
      );
    }
  }
  if (!authored?.jump) {
    drawAllyJump(scene, id, ally.jumpAge, point);
  }
}

/** Drawn friendlies do not enter the collision, damage, indicator or enemy targeting lists. */
export function drawPhantomAllies(scene: ObjectsContext): void {
  const flight = scene.model.state.flight;
  const wing = flight && allyWing(flight);
  if (!wing) {
    return;
  }
  if (flight.phantom?.blockadePhases) {
    drawPhantomBlockades(scene, {
      content: CONTENT,
      flight,
      progress: scene.model.state.progress[6],
    });
  }
  const authored = readAllyArt(scene);
  const depthLimit = playDepth(scene.project(flight.player).y) - 0.00001;
  const jump = authored?.jump;
  for (const ally of wing.departures ?? []) {
    if (jump && authored) {
      drawAuthoredDeparture(scene, { ...authored, jump }, depthLimit, ally);
    } else {
      drawAllyJump(
        scene,
        partKey(`phantomAlly:${ally.id}`, "departure"),
        ally.age,
        scene.project(ally),
      );
    }
  }
  const delay =
    jump && flight.phantom?.allyTurn && wing.departures?.length
      ? allyJumpDuration(scene.reducedMotion, jump)
      : 0;
  const song = activePhantomSong(wing.allies);
  for (const ally of wing.allies) {
    const visual = jump
      ? allyPresentation(scene.reducedMotion, "in", ally.jumpAge * 1000 - delay, jump)
      : { opacity: 1, zoom: 1 };
    if (visual) {
      drawAllyBody(scene, authored, visual, depthLimit, ally);
    }
    if (song?.center === ally) {
      if (authored?.song) {
        drawPhantomSong(scene, authored.song, flight, song);
      } else {
        rim(scene, song.center, song.radius);
      }
    }
  }
  for (const object of flight.objects) {
    if (
      !authored?.song &&
      object.kind === "enemy" &&
      object.enemy &&
      !object.enemy.disabled &&
      phantomSongSpeed(song, object) < 1
    ) {
      rim(scene, object, object.radius + 4);
    }
  }
}
