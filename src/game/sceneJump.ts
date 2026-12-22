// The quantum jump's scenes, its cover and its end.
// Functions over the scene's JumpContext.
import { clamp, clamp01 } from "@andornaut/game-kit/runtime/numbers";
import { logicalView, NO_INSETS, playView } from "@andornaut/game-kit/runtime/view/playView";
import { viewShift } from "@andornaut/game-kit/runtime/view/renderScale";

import { SCREEN } from "../data/screen.ts";
import { START_SHIP_HEADING } from "../data/startShip.ts";
import { isAboard } from "../data/storybook.ts";
import { shipHeading } from "../model/index.ts";
import type { JumpScene } from "../ui/index.ts";
import { PLAY_AREA, START_SCREEN } from "../ui/layout/index.ts";
import { playViewport, sceneFit } from "./camera/index.ts";
import type { GameScene } from "./scene.ts";
import { setWarpBend } from "./warpBend.ts";

/** The scene state and methods this module's functions use. */
export type JumpContext = Partial<Pick<GameScene, "forwardJetComposition">> &
  Pick<
    GameScene,
    "galaxies" | "jumping" | "model" | "scale" | "ship" | "specks" | "storybook" | "warpCover"
  >;

/**
 * The scene the quantum jump plays over now: the map with its centred cinematic ship, the
 * flight with Ada's current facing, or a page without her ship. A page centres on the view,
 * except an aboard page reached by Continue, which centres on its title ship.
 */
export function jumpScene(scene: JumpContext, liveHull = false, continued = false): JumpScene {
  if (scene.model.screen === "start") {
    const area = playView(PLAY_AREA, NO_INSETS, logicalView(SCREEN, scene.scale.displaySize));
    const { x, y } = START_SCREEN.ship.centre;
    return {
      center: { x: area.x + x, y: area.y + y },
      heading: liveHull ? START_SHIP_HEADING : null,
      specks: [],
    };
  }
  const flight = scene.model.state.flight;
  const map = scene.galaxies.isOpen();
  if (!map && scene.model.state.mode === "space" && flight && !scene.model.storyView) {
    return spaceJumpScene(scene);
  }
  const fit = sceneFit(scene);
  const offset = viewShift(fit, playViewport(fit));
  if (map && liveHull) {
    const ship = scene.galaxies.warpShip();
    return {
      center: { x: offset.x + ship.x, y: offset.y + ship.y },
      heading: ship.heading,
      size: ship.size,
      specks: [],
    };
  }
  const page = scene.model.storyView?.page;
  const aboardShip =
    continued && !map && page && isAboard(page.background)
      ? scene.storybook.aboardShipCentre()
      : null;
  const center = aboardShip ?? { x: offset.x + SCREEN.width / 2, y: offset.y + SCREEN.height / 2 };
  return {
    center,
    heading: map ? START_SHIP_HEADING : null,
    specks: [],
  };
}

/** The flight as last drawn: the ship at the play view's centre and the visible specks. */
export function spaceJumpScene(scene: JumpContext): JumpScene {
  const fit = sceneFit(scene);
  const offset = viewShift(fit, playViewport(fit));
  const flight = scene.model.state.flight;
  return {
    center: { x: offset.x + SCREEN.width / 2, y: offset.y + SCREEN.height / 2 },
    heading: flight ? shipHeading(flight.facing) : null,
    specks: scene.specks.map((speck) => ({ x: speck.x + offset.x, y: speck.y + offset.y })),
  };
}

/** The warp ship draws over Ada's: hide hers, in flight and on the galaxy map, until the end. */
export function coverShip(scene: JumpContext): void {
  scene.warpCover = true;
  scene.ship.setVisible(false);
  scene.forwardJetComposition?.hide();
  scene.galaxies.coverShip();
}

/** A jump that ends without a flight has no arrival cue. */
export function jumpCue(
  scene: Pick<GameScene, "feedbackSound" | "model">,
  phase: "arrival" | "departure",
): void {
  const { flight, mode } = scene.model.state;
  if (phase === "departure") {
    scene.feedbackSound.playCue("jumpDeparture");
  } else if (mode === "space" && flight) {
    scene.feedbackSound.playCue("jumpArrival");
  }
}

export function endJump(scene: JumpContext): void {
  scene.jumping = false;
  scene.warpCover = false;
}

/** Direct the warp view to the visible live layer. The overlay is a separate canvas. */
export function setJumpView(
  scene: Pick<
    GameScene,
    "controls" | "galaxies" | "game" | "holdingJumpSource" | "model" | "warpZoom"
  >,
  zoom: number,
  distortion: number,
): void {
  const factor = clamp(0.5, 2, zoom);
  const amount = clamp01(distortion);
  const map = scene.galaxies.isOpen();
  const flight =
    !map &&
    (scene.holdingJumpSource ||
      (scene.model.state.mode === "space" &&
        scene.model.state.flight !== null &&
        !scene.model.storyView));
  const canvas = scene.game.canvas;
  // The tunnel can still use the filter after switching to a scene without a world layer.
  setWarpBend(scene.controls.overlay, canvas, amount);
  scene.galaxies.setWarpView(map ? factor : 1, map ? amount : 0);
  scene.warpZoom = flight && (factor !== 1 || amount !== 0) ? factor : null;
  canvas.toggleAttribute("data-route-warp-distorted", flight && amount > 0);
  if (flight && amount) {
    canvas.style.setProperty("--ada-warp-distortion", String(amount));
  } else {
    canvas.style.removeProperty("--ada-warp-distortion");
  }
}
