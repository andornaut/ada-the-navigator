import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { lerp } from "@andornaut/game-kit/runtime/numbers";
import type { Point, Rect } from "@andornaut/game-kit/runtime/rect";

import { HIT_FLASH, HIT_SHAKE } from "../data/layout.ts";
import type { Vec } from "../data/types.ts";
import { activeProjectileImpacts, type FlightAudio, wreckId } from "../model/flight/index.ts";
import {
  archivedObjectIds,
  type FlightEvent,
  type FlightState,
  type GameState,
} from "../model/index.ts";

/** A frame-to-frame jump of Ada's ship farther than this, in world units, reads as a teleport. */
export const TELEPORT_DISTANCE = 20;

export type FeedbackKind =
  /** A shot other than a missile landed on something other than an enemy. */
  | "hit"
  /** A missile's blast on something other than an enemy. */
  | "rockBlast"
  | "enemyHit"
  /** An enemy lost a weapon, or its life. */
  | "disabled"
  | "damage"
  | "pickup"
  | "credit"
  | "deposit"
  | "teleport"
  | "dock"
  | "outOfAmmo"
  | "upgrade";
export interface FeedbackPulse extends Vec {
  /** A static presentation cue after the model has committed an emergency return. */
  compromised?: true;
  kind: Exclude<
    FeedbackKind,
    "credit" | "dock" | "enemyHit" | "outOfAmmo" | "rockBlast" | "upgrade"
  >;
  age: number;
}
interface Snapshot {
  flight: FlightState;
  seed: number;
  galaxy: number;
  player: Vec;
  shield: number;
  stardust: number;
  deposited: number;
  docked: boolean;
  destroyedEnemies: number;
  impacts: Set<string>;
  objects: Map<string, { enemy: boolean; hp: number; parts: Map<string, number>; point: Vec }>;
}

/** Snapshots copy mutable model values so a later frame can compare actual changes. */
export class ModelFeedback {
  readonly pulses: FeedbackPulse[] = [];
  private previous: Snapshot | undefined;
  private readonly observedSteps = new WeakSet<readonly FlightEvent[]>();

  advance(seconds: number): void {
    for (const pulse of this.pulses) {
      pulse.age += seconds;
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      if (this.pulses[i]!.age > 0.65) {
        this.pulses.splice(i, 1);
      }
    }
  }

  /** A confirmed inventory transaction starts a new baseline without a flight pickup pulse. */
  baseline(state: GameState): void {
    this.previous = undefined;
    this.observe(TELEPORT_DISTANCE, state);
  }

  observe(
    teleportDistance: number,
    state: GameState,
    stepEvents?: readonly FlightEvent[],
    audio: Pick<FlightAudio, "missileHits" | "rockBlast" | "rockBreaks"> = {},
  ): FeedbackKind[] {
    const flight = state.flight;
    const previous = this.previous;
    if (!flight || state.mode !== "space") {
      this.previous = undefined;
      this.pulses.length = 0;
      return [];
    }
    // The scene supplies events only after a completed simulation step. Repeated observations
    // of the same step cannot replay contact feedback while a card or frame holds.
    const fresh = stepEvents && !this.observedSteps.has(stepEvents) ? stepEvents : [];
    if (stepEvents) {
      this.observedSteps.add(stepEvents);
    }
    const collected = fresh.some((event) => event.type === "collected");
    const events = new Set<FeedbackKind>();
    if (fresh.some((event) => event.type === "outOfAmmo")) {
      events.add("outOfAmmo");
    }
    if (audio.rockBlast) {
      events.add("rockBlast");
    }
    if (collected) {
      events.add(fresh.some((event) => event.type === "upgradeCollected") ? "upgrade" : "pickup");
    }
    const next: Snapshot = {
      deposited: state.progress[flight.galaxy].deposited,
      destroyedEnemies: state.progress[flight.galaxy].destroyedEnemies,
      docked: Boolean(state.docked),
      flight,
      galaxy: flight.galaxy,
      impacts: new Set([
        ...flight.shots.flatMap((shot) => shot.hitIds.map((id) => `${shot.id}:${id}`)),
        ...activeProjectileImpacts(flight).map((impact) => impact.id),
      ]),
      objects: new Map(
        flight.objects.map((object) => [
          object.id,
          {
            enemy: object.kind === "enemy",
            hp: object.hp,
            parts: new Map(object.enemy?.hardpoints.map((part) => [part.id, part.hp]) ?? []),
            point: { x: object.x, y: object.y },
          },
        ]),
      ),
      player: { ...flight.player },
      seed: flight.seed,
      shield: flight.shield,
      stardust: state.economy.stardust,
    };
    this.previous = next;
    if (
      !previous ||
      previous.flight !== flight ||
      previous.seed !== next.seed ||
      previous.galaxy !== next.galaxy
    ) {
      this.pulses.length = 0;
      if (collected) {
        this.pulses.push({ ...next.player, age: 0, kind: "pickup" });
      }
      return [...events];
    }
    const contactFor = (id: string) =>
      activeProjectileImpacts(flight).findLast(
        (impact) => impact.targetId === id && !previous.impacts.has(impact.id),
      );
    const pulse = (kind: FeedbackPulse["kind"], point: Vec) =>
      this.pulses.push({ ...point, age: 0, kind });
    const emit = (kind: FeedbackPulse["kind"], point: Vec) => {
      events.add(kind);
      pulse(kind, point);
    };
    // The marker is the same for every target, but only an enemy has the enemy cues.
    const strike = (id: string, enemy: boolean, kind: "hit" | "disabled", point: Vec) => {
      if (enemy) {
        events.add(kind === "hit" ? "enemyHit" : "disabled");
      } else if (
        // A rock break or a missile's blast replaces the hit cue, not its marker.
        !audio.missileHits?.includes(id) &&
        !audio.rockBreaks?.some((rock) => rock.id === id)
      ) {
        events.add("hit");
      }
      // A destroyed enemy's destruction art replaces its markers.
      if (kind === "hit" || !next.objects.has(wreckId(id))) {
        pulse(kind, point);
      }
    };
    // Shield recharge shows only on the shield bar.
    if (next.shield < previous.shield) {
      emit("damage", next.player);
    }
    const docked = next.docked && !previous.docked;
    if (docked) {
      events.add("dock");
    }
    if (collected) {
      pulse("pickup", next.player);
    } else if (!docked && next.stardust > previous.stardust) {
      // Chart sales on docking share the dock cue.
      // Job rewards and other balance credits sound the credit tone without a contact pulse.
      events.add("credit");
    }
    if (next.deposited > previous.deposited) {
      emit("deposit", next.player);
    }
    if (
      Math.hypot(next.player.x - previous.player.x, next.player.y - previous.player.y) >
      teleportDistance
    ) {
      emit("teleport", next.player);
    }
    for (const [id, object] of next.objects) {
      const before = previous.objects.get(id);
      if (!before) {
        continue;
      }
      let hit = object.hp < before.hp;
      let disabled = false;
      for (const [part, hp] of object.parts) {
        const oldHp = before.parts.get(part);
        hit ||= oldHp !== undefined && hp < oldHp;
        disabled ||= oldHp !== undefined && oldHp > 0 && hp <= 0;
      }
      if (hit) {
        strike(
          id,
          object.enemy,
          disabled || object.hp <= 0 ? "disabled" : "hit",
          contactFor(id) ?? object.point,
        );
      }
    }
    let removedDestroyed = Math.max(0, next.destroyedEnemies - previous.destroyedEnemies);
    const archived = archivedObjectIds(flight);
    for (const [id, before] of previous.objects) {
      if (next.objects.has(id) || archived.has(id)) {
        continue;
      }
      if (before.enemy && removedDestroyed > 0) {
        strike(id, true, "disabled", before.point);
        removedDestroyed--;
      } else if (
        contactFor(id) ||
        flight.shots.some(
          (shot) => shot.hitIds.includes(id) && !previous.impacts.has(`${shot.id}:${id}`),
        )
      ) {
        strike(id, before.enemy, "hit", contactFor(id) ?? before.point);
      }
    }
    // Bound effects even when many objects take damage in one frame.
    this.pulses.splice(0, Math.max(0, this.pulses.length - 48));
    return [...events];
  }
}

/**
 * The hit flash's opacity sinceMs after the latest shield hit: immediate peak, then a smooth
 * decay to zero. Reduced motion never draws it.
 */
export function hitFlashAlpha(reducedMotion: boolean, sinceMs: number): number {
  if (reducedMotion || !(sinceMs >= 0) || sinceMs >= HIT_FLASH.duration) {
    return 0;
  }
  if (sinceMs <= HIT_FLASH.peak) {
    return 1;
  }
  const u = (sinceMs - HIT_FLASH.peak) / (HIT_FLASH.duration - HIT_FLASH.peak);
  return 1 - u ** HIT_FLASH.fadeExponent;
}

/** HIT_FLASH.colour as the number Phaser's fill style takes. */
export const HIT_FLASH_FILL = hexColour(HIT_FLASH.colour);

/** Move the border within the play view, independently of the camera kick. */
function hitFlashFrame(cssZoom: number, sinceMs: number, area: Rect): Rect {
  const { poses } = HIT_FLASH;
  for (let i = 1; i < poses.length; i++) {
    const to = poses[i]!;
    if (sinceMs <= to.ms) {
      const from = poses[i - 1]!;
      const t = (sinceMs - from.ms) / (to.ms - from.ms);
      const inset = lerp(from.inset, to.inset, t) / cssZoom;
      return {
        height: area.height - 2 * inset,
        width: area.width - 2 * inset,
        x: area.x + inset + lerp(from.x, to.x, t) / cssZoom,
        y: area.y + inset + lerp(from.y, to.y, t) / cssZoom,
      };
    }
  }
  return area;
}

/** Four non-overlapping bands measured in CSS pixels, in the camera's logical coordinates. */
export function hitFlashBands(cssZoom: number, sinceMs: number, area: Rect): Rect[] {
  const band = HIT_FLASH.width / cssZoom;
  const { height, width, x, y } = hitFlashFrame(cssZoom, sinceMs, area);
  return [
    { height: band, width, x, y },
    { height: band, width, x, y: y + height - band },
    { height: height - 2 * band, width: band, x, y: y + band },
    { height: height - 2 * band, width: band, x: x + width - band, y: y + band },
  ];
}

/**
 * A camera's shake effect as Phaser's Shake keeps it: while running, its preRender translates the
 * camera's zoomed view matrix by the offset, in world units.
 */
export interface CameraShake {
  _offsetX: number;
  readonly _offsetY: number;
  readonly isRunning: boolean;
  readonly progress: number;
}

/**
 * Phaser supplies the shake clock. Give the camera a full kick on the hit frame, then
 * two smaller reversals. Cancel the camera translation on the independently moving border.
 */
export function applyHitShake(cssZoom: number, shake: CameraShake): Point {
  if (!shake.isRunning) {
    return { x: 0, y: 0 };
  }
  const { progress } = shake;
  const displacement = HIT_SHAKE.offset * (1 - progress) * Math.cos(3 * Math.PI * progress);
  shake._offsetX = displacement / cssZoom;
  return { x: -shake._offsetX, y: -shake._offsetY };
}
