import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const homes = ["core", ...GALAXIES] as const;
const manifests = homes.map((home) => `public${manifestUrl(home)}`);
const producers = ["haze", "backdrop-decorations", "backdrop"];
// Include static imports evaluated by the producers, even when they only use a shared helper.
const inputs = [
  "art/backdrop-check.ts",
  "art/build-paths.json",
  "art/sources/archie-heavy-packing.json",
  "art/tools/backdrop-decorations.ts",
  "art/tools/backdrop-field.ts",
  "art/tools/backdrop.ts",
  "art/tools/capital-tops.ts",
  "art/tools/crafts.ts",
  "art/tools/debris.ts",
  "art/tools/decoration-models.ts",
  "art/tools/enemy-outline.ts",
  "art/tools/enemy-size.ts",
  "art/tools/fleet-models.ts",
  "art/tools/fleet.ts",
  "art/tools/haze.ts",
  "art/tools/heavies.ts",
  "art/tools/heavy-restraint.ts",
  "art/tools/hull-roots.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/projection.ts",
  "art/tools/retaliator-models.ts",
  "art/tools/shard-geometry.ts",
  "art/tools/shard-palette-pack.ts",
  "art/tools/sheet-grid.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "art/tools/solid.ts",
  "art/tools/visible.ts",
  "package.json",
  "public/art/andromeda/enemies/hostileStationGarnet-hardpoints.json",
  "public/art/asteroids.json",
  "public/art/cartwheel/enemies/hostileStationClaim-hardpoints.json",
  "public/art/cartwheel/enemies/platformWheel-hardpoints.json",
  "public/art/enemies/archie-hardpoints.json",
  "public/art/enemies/fleetCapital-hardpoints.json",
  "public/art/enemies/fleetCapitalBroad-hardpoints.json",
  "public/art/enemies/fleetCapitalCrossbow-hardpoints.json",
  "public/art/enemies/fleetCapitalForked-hardpoints.json",
  "public/art/enemies/fleetCapitalManta-hardpoints.json",
  "public/art/enemies/fleetCapitalOutrigger-hardpoints.json",
  "public/art/enemies/fleetFrigate-hardpoints.json",
  "public/art/enemies/fleetFrigateTwin-hardpoints.json",
  "public/art/enemies/fleetRetaliator-hardpoints.json",
  "public/art/enemies/fleetRetaliatorCargoHauler-hardpoints.json",
  "public/art/enemies/fleetRetaliatorMiningFreighter-hardpoints.json",
  "public/art/enemies/hostileStationCoral-hardpoints.json",
  "public/art/galaxies.json",
  "public/art/needle/band.json",
  "public/art/space-palette.json",
  "src/data/andromeda.ts",
  "src/data/asteroidCatalog.ts",
  "src/data/authoredDialogue.ts",
  "src/data/capitalBosses.ts",
  "src/data/capitalCaptains.ts",
  "src/data/content.ts",
  "src/data/controlWords.ts",
  "src/data/conversations.ts",
  "src/data/dialogueText.ts",
  "src/data/economy.ts",
  "src/data/enemyActors.ts",
  "src/data/enemyCatalog.ts",
  "src/data/enemyDefeat.ts",
  "src/data/enemyDimensions.ts",
  "src/data/enemyEngineLevels.ts",
  "src/data/enemyIdentity.ts",
  "src/data/enemyMuzzles.ts",
  "src/data/enemyNavigation.ts",
  "src/data/enemyRandom.ts",
  "src/data/enemySignatures.ts",
  "src/data/enemyWeaponLevels.ts",
  "src/data/galaxies.ts",
  "src/data/hostileStations.ts",
  "src/data/itemNames.ts",
  "src/data/jobs.ts",
  "src/data/labels.ts",
  "src/data/landmarkScanCopy.ts",
  "src/data/needleCopy.ts",
  "src/data/phantom.ts",
  "src/data/premiseCopy.ts",
  "src/data/questRewards.ts",
  "src/data/ranges.ts",
  "src/data/shipPhysics.ts",
  "src/data/spawnTargets.ts",
  "src/data/targetMarkers.ts",
  "src/data/types.ts",
  "src/data/weaponCatalog.ts",
  "src/data/world.ts",
  "src/lib/svgText.ts",
  "src/model/shipHeadingContract.ts",
];

function sharedBackdropInput(): string {
  return JSON.stringify(
    homes.map((home) => {
      const { assets, galaxies, backdrop, backdropHaze, backdropLayers } = readManifest(home);
      return {
        assets: assets.filter(({ id }) => /^(?:backdrop-decoration-|nebula-)|-haze$/.test(id)),
        galaxies,
        backdrop,
        backdropHaze,
        backdropLayers,
      };
    }),
  );
}

function buildBackdrop(): void {
  const scratch = mkdtempSync(join(tmpdir(), "ada-backdrop-"));
  try {
    for (const file of [...inputs, ...manifests]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(root, file), destination);
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    for (const producer of producers) {
      console.log(`Building ${producer}`);
      execFileSync(process.execPath, [`art/tools/${producer}.ts`], {
        cwd: scratch,
        stdio: "inherit",
      });
    }

    for (const file of manifests) {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(scratch, file)))) {
        throw new Error(
          `Backdrop changes shared art (${file}). Rebuild with the aggregate before regenerating this phase.`,
        );
      }
    }
    for (const file of paths.backdrop) readFileSync(join(scratch, file));
    for (const file of paths.backdrop) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      copyFileSync(join(scratch, file), join(root, file));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function backdropPhase(sharedInputs: readonly string[]): CommandOptions {
  return {
    check: { paths: paths.backdrop },
    sets: {
      backdrop: {
        build: buildBackdrop,
        derivedInput: { paths: manifests, read: sharedBackdropInput },
        inputs,
        outputs: paths.backdrop,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...manifests],
      manifest: "art/backdrop-fingerprints.json",
      sharedInputs,
    },
  };
}
