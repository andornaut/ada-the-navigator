// What Home and the galaxy map load ahead of the jump they offer.
// Functions over the scene's AheadContext.
import type { GalaxyNumber } from "../data/types.ts";
import type { GameScene } from "./scene.ts";
import { loadGalaxyAhead, travelPieces } from "./sceneAssets.ts";
import { prepareArrival } from "./sceneBackdrop.ts";

/** The scene state this module's functions use. */
type AheadContext = Pick<GameScene, "jumping" | "load" | "model" | "settingsOpen">;

/** The page state that decides whether anything loads ahead. */
export interface AheadPage {
  readonly hidden: boolean;
  /** The browser asks pages to load less. */
  readonly saveData: boolean;
}

export const aheadPage = (): AheadPage => ({
  hidden: document.hidden,
  saveData:
    (navigator as { readonly connection?: { readonly saveData?: boolean } }).connection
      ?.saveData === true,
});

/** The galaxy the shown page offers a jump to: Continue's flight, or the map's selection. */
export function aheadGalaxy(scene: AheadContext, page: AheadPage): GalaxyNumber | null {
  const { model } = scene;
  if (page.hidden || page.saveData || scene.jumping) {
    return null;
  }
  if (model.screen === "start") {
    return scene.settingsOpen ? null : (model.continueFlightGalaxy ?? null);
  }
  const selected = model.galaxyMapSelection;
  return selected !== null &&
    !model.galaxyMapStays &&
    !model.routeFlight &&
    model.isUnlocked(selected)
    ? selected
    : null;
}

/** The files the scene's loader holds. */
export function heldFiles({ load }: Pick<GameScene, "load">): number {
  return load.isLoading() ? load.list.size + load.inflight.size + load.queue.size : 0;
}

/**
 * Everything a jump to the galaxy asks for, one piece a step: its art, the art around the flight
 * Continue restores and the parts of the first frame. Yields false when a step was the last its
 * frame has time for, and returns false once a file fails.
 */
export function* aheadPieces(
  scene: AheadContext &
    Parameters<typeof loadGalaxyAhead>[0] &
    Parameters<typeof prepareArrival>[0],
  galaxy: GalaxyNumber,
): Generator<boolean, boolean> {
  if (!(yield* loadGalaxyAhead(scene, galaxy))) {
    return false;
  }
  const flight = scene.model.continueFlight;
  if (flight?.galaxy === galaxy) {
    const pieces = travelPieces(scene, flight, flight.player);
    while (!pieces.next().done) {
      yield true;
    }
  }
  while (heldFiles(scene) > 0) {
    yield false;
  }
  while (prepareArrival(scene, galaxy)) {
    yield false;
  }
  return true;
}
