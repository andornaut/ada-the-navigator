import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCommand, type CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const producers = ["weapon-solids", "enemy-weapons", "destruction", "resource-pickups"];
const manifests = [
  "public/art/manifest.json",
  ...GALAXIES.map((galaxy) => `public/art/${galaxy}/manifest.json`),
];
const outputs = paths.weapons;
const inputs = [
  ".nvmrc",
  ".prettierrc",
  "art/build-paths.json",
  "art/tools/capital-tops.ts",
  "art/tools/crafts.ts",
  "art/tools/debris.ts",
  "art/tools/destruction.ts",
  "art/tools/enemy-outline.ts",
  "art/tools/enemy-size.ts",
  "art/tools/enemy-weapons.ts",
  "art/tools/fleet-models.ts",
  "art/tools/fleet.ts",
  "art/tools/hull-roots.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/ore.ts",
  "art/tools/palette.ts",
  "art/tools/projection.ts",
  "art/tools/resource-glyphs.ts",
  "art/tools/resource-pickups.ts",
  "art/tools/retaliator-models.ts",
  "art/tools/shard-geometry.ts",
  "art/tools/shard-palette-pack.ts",
  "art/tools/sheet-grid.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "art/tools/solid.ts",
  "art/tools/sprite-sheet.ts",
  "art/tools/svg-text.ts",
  "art/tools/visible.ts",
  "art/tools/weapon-solids.ts",
  "art/weapons-check.ts",
  "package-lock.json",
  "package.json",
  "public/art/galaxies.json",
  "public/art/space-palette.json",
  "src/data/capitalBosses.ts",
  "src/data/capitalCaptains.ts",
  "src/data/enemyDimensions.ts",
  "src/data/enemyIdentity.ts",
  "src/data/enemyRandom.ts",
  "src/data/enemySignatures.ts",
  "src/data/galaxies.ts",
  "src/model/shipHeadingContract.ts",
];

const ownsRow = ({ id }: { id: string }) =>
  /^weapon-(rapidMissile|heavyMissile|enemyRapidMissile|enemyHeavyMissile|mine)-/.test(id) ||
  id === "stardust" ||
  id === "ore-nugget";

function sharedWeaponInput(): string {
  const core = readManifest("core");
  return JSON.stringify({
    rows: core.assets.filter(ownsRow),
    enemyWeapons: core.enemyWeapons,
    galaxyRows: GALAXIES.map((galaxy) => readManifest(galaxy).assets.filter(ownsRow)),
  });
}

function buildWeapons(): void {
  for (const galaxy of GALAXIES) {
    const stray = readManifest(galaxy).assets.find(ownsRow);
    if (stray) {
      throw new Error(
        `Weapons row ${stray.id} belongs in Core. Repair the ${galaxy} manifest before regenerating weapon art.`,
      );
    }
  }

  const scratch = mkdtempSync(join(tmpdir(), "ada-weapons-"));
  try {
    for (const file of [...inputs, ...manifests]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(root, file), destination);
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    for (const file of outputs) mkdirSync(dirname(join(scratch, file)), { recursive: true });
    for (const producer of producers) {
      execFileSync(process.execPath, [`art/tools/${producer}.ts`], {
        cwd: scratch,
        stdio: "inherit",
      });
    }

    for (const file of manifests) {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(scratch, file)))) {
        throw new Error(
          `Weapons changes shared art (${file}). Run node art/build.ts weapons, then refresh the affected receipts.`,
        );
      }
    }
    for (const file of outputs) {
      copyFileSync(join(scratch, file), join(root, file));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function weaponsPhase(sharedInputs: readonly string[] = []): CommandOptions {
  return {
    check: { paths: outputs },
    sets: {
      weapons: {
        build: buildWeapons,
        derivedInput: { paths: manifests, read: sharedWeaponInput },
        inputs,
        outputs,
      },
    },
    validation: {
      inputPaths: [...new Set([...sharedInputs, ...inputs, ...manifests])],
      manifest: "art/weapons-fingerprints.json",
      sharedInputs,
    },
  };
}

if (import.meta.main) {
  process.chdir(root);
  process.exitCode = await buildCommand(weaponsPhase(), process.argv.slice(2));
}
