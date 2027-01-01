// The quantum jump's scenes, its cover and its end.
// Functions over the scene's JumpContext.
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
type JumpContext = Partial<Pick<GameScene, "forwardJetComposition">> &
  Pick<GameScene, "galaxies" | "jumping" | "model" | "scale" | "ship" | "storybook" | "warpCover">;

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
  };
}

/** The flight as last drawn: the ship at the play view's centre. */
export function spaceJumpScene(scene: JumpContext): JumpScene {
  const fit = sceneFit(scene);
  const offset = viewShift(fit, playViewport(fit));
  const flight = scene.model.state.flight;
  return {
    center: { x: offset.x + SCREEN.width / 2, y: offset.y + SCREEN.height / 2 },
    heading: flight ? shipHeading(flight.facing) : null,
  };
}

/** The warp ship draws over Ada's: hide hers, in flight and on the galaxy map, until the end. */
export function coverShip(scene: JumpContext): void {
  scene.warpCover = true;
  scene.ship.setVisible(false);
  scene.forwardJetComposition?.hide();
  scene.galaxies.coverShip();
}

export function endJump(scene: JumpContext): void {
  scene.jumping = false;
  scene.warpCover = false;
}

/** Bends the live world by a signed amount, or restores it at 0. */
export function bendWorld(scene: Pick<GameScene, "controls" | "game">, amount: number): void {
  const canvas = scene.game.canvas;
  setWarpBend(scene.controls.overlay, canvas, amount);
  canvas.toggleAttribute("data-route-warp-distorted", amount !== 0);
  if (amount) {
    canvas.style.setProperty("--ada-warp-distortion", String(Math.abs(amount)));
  } else {
    canvas.style.removeProperty("--ada-warp-distortion");
  }
}
