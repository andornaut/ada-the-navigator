import { resolve } from "node:path";

import type { ChunkGroup } from "@andornaut/game-kit/build/gameConfig";
import { normalizePath } from "vite";

// These authored JSON modules travel with the deferred game and often outlive source updates.
const AUTHORED_GEOMETRY = [
  "public/art/andromeda/enemies/hostileStationGarnet-hardpoints.json",
  "public/art/asteroids.json",
  "public/art/cartwheel/debris.json",
  "public/art/cartwheel/enemies/hostileStationClaim-hardpoints.json",
  "public/art/cartwheel/enemies/platformWheel-hardpoints.json",
  "public/art/cartwheel/ore-field.json",
  "public/art/enemies/archie-hardpoints.json",
  "public/art/enemies/fleetCapital-hardpoints.json",
  "public/art/enemies/fleetCapitalBroad-hardpoints.json",
  "public/art/enemies/fleetCapitalCrossbow-hardpoints.json",
  "public/art/enemies/fleetCapitalForked-hardpoints.json",
  "public/art/enemies/fleetCapitalManta-hardpoints.json",
  "public/art/enemies/fleetCapitalOutrigger-hardpoints.json",
  "public/art/enemies/fleetFighter-jets.json",
  "public/art/enemies/fleetFrigate-hardpoints.json",
  "public/art/enemies/fleetFrigateTwin-hardpoints.json",
  "public/art/enemies/fleetInterceptor-jets.json",
  "public/art/enemies/fleetRetaliator-hardpoints.json",
  "public/art/enemies/fleetRetaliator-jets.json",
  "public/art/enemies/fleetRetaliatorCargoHauler-hardpoints.json",
  "public/art/enemies/fleetRetaliatorCargoHauler-jets.json",
  "public/art/enemies/fleetRetaliatorMiningFreighter-hardpoints.json",
  "public/art/enemies/fleetRetaliatorMiningFreighter-jets.json",
  "public/art/enemies/fleetSwarm-jets.json",
  "public/art/enemies/hostileStationCoral-hardpoints.json",
  "public/art/enemy-weapons.json",
  "public/art/friendly-whales.json",
  "public/art/galaxies.json",
  "public/art/jobs.json",
  "public/art/needle/channels.json",
  "public/art/needle/eye.json",
  "public/art/needle/ring-gates.json",
  "public/art/ore-nugget.json",
  "public/art/pickups/pickups.json",
  "public/art/projects.json",
  "public/art/quantum-jump.json",
  "public/art/ship-nose.json",
  "public/art/stardust.json",
  "public/art/whirlpool/debris.json",
];

// The chunk group that keeps the authored geometry in its own chunk, for gameViteConfig's chunkGroups.
export function authoredGeometryChunk(repoRoot: string): ChunkGroup {
  const geometry = new Set(AUTHORED_GEOMETRY.map((path) => normalizePath(resolve(repoRoot, path))));
  return {
    name: "authored-geometry",
    test: (id) => geometry.has(normalizePath(id)),
  };
}
