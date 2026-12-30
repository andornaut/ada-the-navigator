import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../../data/economy.ts";
import type { GameContent } from "../../data/types.ts";
import { rollHeavyDefeatUpgrade } from "../drops.ts";
import { claimHostileStationDefeat } from "../hostileStations/index.ts";
import type { FlightEvent, FlightState, SpaceObject } from "../types.ts";
import { releaseStardust } from "./destruction.ts";

/**
 * Drops the station's Stardust as a capital ship's, or its upgrade, and credits its defeat. Claims
 * while the authoritative body is owned, before cleanup or depletion leaves flight.
 */
export function queueHostileStationReward(
  flight: FlightState,
  events: FlightEvent[],
  body: SpaceObject,
  content: GameContent,
): void {
  if (body.enemy?.archetype !== "hostileStation") {
    return;
  }
  const defeat = claimHostileStationDefeat(flight, body);
  if (!defeat) {
    return;
  }
  const { amount, id } = defeat;
  if (!events.some((event) => event.type === "hostileStationDefeated" && event.id === id)) {
    const depleted = events.findIndex((event) => event.type === "depleted");
    events.splice(depleted < 0 ? events.length : depleted, 0, {
      id,
      type: "hostileStationDefeated",
    });
  }
  if (amount <= 0) {
    return;
  }
  if (rollHeavyDefeatUpgrade(ECONOMY, { id: body.id, seed: flight.seed }, "hostileStation")) {
    flight.objects.push({
      hp: 1,
      id: `drop:${flight.nextId++}`,
      kind: "pickup",
      radius: content.tuning.flight.pickupRadius,
      role: "drop",
      upgrade: true,
      x: body.x,
      y: body.y,
    });
    return;
  }
  releaseStardust(
    [],
    body,
    ECONOMY.destruction.capital.spread,
    randomStream(flight.seed, `wreck:${body.id}`),
    amount,
    { at: flight.time, from: { x: body.x, y: body.y } },
    flight,
  );
}
