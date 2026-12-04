import { LIGHT_FIELD } from "../art/index.ts";
import type { Vec } from "../data/types.ts";
import type { RescueHandoff } from "../model/game/index.ts";
import type { FlightState } from "../model/index.ts";
import { flightWorldContext, worldPoint } from "../model/world/index.ts";
import type { GameScene } from "./scene.ts";
import { drawPulse } from "./sceneHud.ts";
import { drawTow } from "./sceneWorld.ts";

const GLIDE_SECONDS = 0.4;
const TELEPORT_SECONDS = 0.3;
const REDUCED_FADE_SECONDS = 0.2;

/** The paid craft remains visible only for its local departure effect. */
export interface RescueHandoffDisplay {
  readonly handoff: RescueHandoff;
  readonly flight: FlightState;
  readonly started: number;
}

export function rescueHandoffSeconds(reducedMotion: boolean): number {
  return reducedMotion ? REDUCED_FADE_SECONDS : GLIDE_SECONDS + TELEPORT_SECONDS;
}

export function drawRescueHandoff(scene: GameScene, display: RescueHandoffDisplay): void {
  const { flight, handoff, started } = display;
  if (scene.model.state.flight !== flight) {
    return;
  }
  const age = flight.time - started;
  if (age < 0 || age >= rescueHandoffSeconds(scene.reducedMotion)) {
    return;
  }
  const world = flightWorldContext(flight);
  const from = worldPoint(world, flight.player, handoff.craft);
  if (scene.reducedMotion) {
    drawTow(scene, { ...from, item: handoff.craft.item }, false, 1 - age / REDUCED_FADE_SECONDS);
    return;
  }
  const to = worldPoint(world, from, handoff.recipient);
  if (age < GLIDE_SECONDS) {
    const fraction = Math.min(1, age / GLIDE_SECONDS);
    const point: Vec = {
      x: from.x + (to.x - from.x) * fraction,
      y: from.y + (to.y - from.y) * fraction,
    };
    drawTow(scene, { ...point, item: handoff.craft.item }, false);
    return;
  }
  const pulse = { ...to, age: age - GLIDE_SECONDS, kind: "teleport" as const };
  if (scene.light) {
    drawPulse(scene, LIGHT_FIELD.keyline, pulse);
  }
  drawPulse(scene, 0, pulse);
}
