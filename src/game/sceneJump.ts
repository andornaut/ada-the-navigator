// The quantum jump's scenes, its cover and its end.
// Functions over the scene's JumpContext.
import { SCREEN } from "../data/screen.ts";
import { shipHeading } from "../model/index.ts";
import type { JumpScene } from "../ui/index.ts";
import { sceneFit, viewShift } from "./camera/index.ts";
import type { GameScene } from "./scene.ts";

/** The scene state and methods this module's functions use. */
export type JumpContext = Partial<Pick<GameScene, "forwardJetComposition" | "light">> &
  Pick<GameScene, "galaxies" | "jumping" | "model" | "scale" | "ship" | "specks" | "warpCover">;

/**
 * The scene the quantum jump plays over now, centred on the play view: the galaxy map with Ada's
 * route ship, the flight, or a page without her ship.
 */
export function jumpScene(scene: JumpContext): JumpScene {
  const flight = scene.model.state.flight;
  if (!scene.galaxies.isOpen() && scene.model.state.mode === "space" && flight) {
    return spaceJumpScene(scene);
  }
  const offset = viewShift(sceneFit(scene));
  const center = { x: offset.x + SCREEN.width / 2, y: offset.y + SCREEN.height / 2 };
  return {
    center,
    heading: scene.galaxies.isOpen() ? scene.galaxies.shipHeading() : null,
    specks: [],
  };
}

/** The flight as last drawn: the ship at the play view's centre and the visible specks. */
export function spaceJumpScene(scene: JumpContext): JumpScene {
  const offset = viewShift(sceneFit(scene));
  const flight = scene.model.state.flight;
  const colour = { lightField: scene.light ?? false };
  return {
    ...colour,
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

export function endJump(scene: JumpContext): void {
  scene.jumping = false;
  scene.warpCover = false;
}

const svgNamespace = "http://www.w3.org/2000/svg";
const bends = new WeakMap<
  HTMLCanvasElement,
  { svg: SVGSVGElement; warp: SVGFEDisplacementMapElement }
>();

function setBend(canvas: HTMLCanvasElement, host: HTMLElement, amount: number): void {
  let bend = bends.get(canvas);
  if (amount === 0) {
    bend?.svg.remove();
    bends.delete(canvas);
    return;
  }
  if (!bend) {
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.classList.add("ada-warp-filter");
    svg.setAttribute("aria-hidden", "true");
    const filter = document.createElementNS(svgNamespace, "filter");
    filter.id = "ada-route-warp-bend";
    const noise = document.createElementNS(svgNamespace, "feTurbulence");
    noise.setAttribute("type", "fractalNoise");
    noise.setAttribute("baseFrequency", "0.009 0.014");
    noise.setAttribute("result", "bend");
    const warp = document.createElementNS(svgNamespace, "feDisplacementMap");
    warp.setAttribute("in", "SourceGraphic");
    warp.setAttribute("in2", "bend");
    warp.setAttribute("xChannelSelector", "R");
    warp.setAttribute("yChannelSelector", "G");
    filter.append(noise, warp);
    svg.append(filter);
    host.append(svg);
    bend = { svg, warp };
    bends.set(canvas, bend);
  }
  bend.warp.setAttribute("scale", String(20 * amount));
}

/** Direct the warp view to the visible live layer. The overlay is a separate canvas. */
export function setRouteWarpView(
  scene: Pick<GameScene, "controls" | "galaxies" | "game" | "warpZoom">,
  zoom: number,
  distortion: number,
): void {
  const factor = Math.min(2, Math.max(0.5, zoom));
  const amount = Math.min(1, Math.max(0, distortion));
  const map = scene.galaxies.isOpen();
  const canvas = scene.game.canvas;
  setBend(canvas, scene.controls.overlay, amount);
  scene.galaxies.setWarpView(map ? factor : 1, map ? amount : 0);
  scene.warpZoom = !map && (factor !== 1 || amount !== 0) ? factor : null;
  canvas.toggleAttribute("data-route-warp-distorted", !map && amount > 0);
  if (!map && amount) {
    canvas.style.setProperty("--ada-warp-distortion", String(amount));
  } else {
    canvas.style.removeProperty("--ada-warp-distortion");
  }
}
