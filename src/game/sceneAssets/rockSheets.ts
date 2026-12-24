import { type VectorSheet, vectorSheetKey, vectorSheetSource } from "../../art/index.ts";
import { ASTEROID_ART, type AsteroidArt } from "../../data/asteroidCatalog.ts";

interface RockSheetFrame {
  readonly path: string;
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly intrinsicWidth: number;
  readonly intrinsicHeight: number;
}

const rockSheetFrames = new Map<string, RockSheetFrame>();
function registerRockSheets(rocks: readonly AsteroidArt[], intrinsicScale: number): void {
  for (const rock of rocks) {
    const path = rock.svgSheet;
    if (!path) {
      continue;
    }
    const { height, width } = rock.frame;
    rock.frames.forEach(({ file }, index) => {
      rockSheetFrames.set(file, {
        height,
        id: `${rock.id}-${index}`,
        intrinsicHeight: height * intrinsicScale,
        intrinsicWidth: width * intrinsicScale,
        path,
        width,
      });
    });
  }
}
registerRockSheets([...ASTEROID_ART.asteroids, ...ASTEROID_ART.crystals.rocks], 1);

type RockSheetComplete = (key: string, type: string, source: VectorSheet) => void;

interface RockSheetScene {
  readonly cache: { readonly xml: { get(key: string): unknown } };
  readonly load: {
    once(event: string, complete: RockSheetComplete): unknown;
    xml(key: string, path: string): unknown;
  };
  rockQueued: boolean;
}

interface RockSheetPorts<Scene extends RockSheetScene> {
  queueRockSvg(scene: Scene, file: string, path: string): void;
}

const loadingRockSheets = new WeakMap<RockSheetScene, Map<string, string[]>>();

/** Asks again for each sheet not here yet; the loader ignores one on its way. */
export function loadPendingRockSheets(scene: RockSheetScene): void {
  for (const path of loadingRockSheets.get(scene)?.keys() ?? []) {
    scene.load.xml(vectorSheetKey(path), path);
  }
}

/** Queue a registered sheet frame, returning false for standalone SVGs. */
export function queueRockSheetFrame<Scene extends RockSheetScene>(
  scene: Scene,
  { queueRockSvg }: RockSheetPorts<Scene>,
  file: string,
): boolean {
  const frame = rockSheetFrames.get(file);
  if (!frame) {
    return false;
  }
  const { path } = frame;
  const key = vectorSheetKey(path);
  const queueFrame = (logicalFile: string, xml: VectorSheet): void => {
    try {
      const source = vectorSheetSource(xml, path, rockSheetFrames.get(logicalFile)!);
      queueRockSvg(scene, logicalFile, source);
    } catch (error) {
      // Malformed optional art keeps the same fallback as a missing individual rock frame.
      console.warn(error);
    }
  };
  const xml = scene.cache.xml.get(key) as VectorSheet | undefined;
  if (xml) {
    queueFrame(file, xml);
    scene.rockQueued = true;
    return true;
  }
  let loading = loadingRockSheets.get(scene);
  if (!loading) {
    loading = new Map();
    loadingRockSheets.set(scene, loading);
  }
  const pending = loading.get(path);
  if (pending) {
    pending.push(file);
    return true;
  }
  const requested = [file];
  loading.set(path, requested);
  // The loader's existing automatic retry repeats the XML request with the same key.
  scene.load.once(`filecomplete-xml-${key}`, (_key: string, _type: string, source: VectorSheet) => {
    loading.delete(path);
    for (const logicalFile of requested) {
      queueFrame(logicalFile, source);
    }
  });
  scene.load.xml(key, path);
  scene.rockQueued = true;
  return true;
}
