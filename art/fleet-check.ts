import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCommand, type CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest, type Sidecars } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifests = ["core", ...GALAXIES] as const;
const manifestPaths = manifests.map((name) => `public${manifestUrl(name)}`);
const outputs = new Set<string>(paths.fleet);
const sharedInputs = [".nvmrc", "package-lock.json"];
const inputs = [
  ".prettierrc",
  ".prettierignore",
  "art/build-paths.json",
  "art/fleet-check.ts",
  "art/sources/archie-heavy-packing.json",
  "art/tools/capital-tops.ts",
  "art/tools/core-manifest-seed.ts",
  "art/tools/crafts.ts",
  "art/tools/enemy-outline.ts",
  "art/tools/enemy-size.ts",
  "art/tools/fleet-models.ts",
  "art/tools/fleet.ts",
  "art/tools/heavies.ts",
  "art/tools/heavy-restraint.ts",
  "art/tools/hostile-stations.ts",
  "art/tools/hull-roots.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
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
  "art/tools/station-models.ts",
  "art/tools/svg-text.ts",
  "art/tools/visible.ts",
  "package.json",
  "src/data/capitalBosses.ts",
  "src/data/capitalCaptains.ts",
  "src/data/enemyDimensions.ts",
  "src/data/enemyIdentity.ts",
  "src/data/enemyRandom.ts",
  "src/data/enemySignatures.ts",
  "src/data/galaxies.ts",
  "src/model/shipHeadingContract.ts",
  "tools/enemy-hardpoints.json",
];

function referencesOutput(path: unknown): boolean {
  return typeof path === "string" && outputs.has(`public${path}`);
}

function fleetManifestInput(): string {
  return JSON.stringify(
    manifests.map((name) => {
      const { assets, galaxies, sidecars } = readManifest(name);
      return {
        assets: assets.filter(
          (entry) => entry.id === "ore-nugget" || ("path" in entry && referencesOutput(entry.path)),
        ),
        galaxies,
        sidecars: Object.entries((sidecars ?? {}) as Sidecars).flatMap(([craft, kinds]) =>
          Object.entries(kinds).flatMap(([kind, path]) =>
            referencesOutput(path) ? [[craft, kind, path]] : [],
          ),
        ),
      };
    }),
  );
}

function buildFleet(): void {
  const scratch = mkdtempSync(join(tmpdir(), "ada-fleet-"));
  try {
    const shared = manifestPaths.map((file) => readFileSync(join(root, file)));
    for (const file of [...inputs, ...manifestPaths]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(root, file), destination);
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    for (const [producer, ...args] of [
      ["fleet"],
      ["core-manifest-seed", "--ore-nugget"],
      ["heavies"],
      ["hostile-stations"],
    ]) {
      execFileSync(process.execPath, [`art/tools/${producer}.ts`, ...args], {
        cwd: scratch,
        stdio: "inherit",
      });
    }
    for (const [index, file] of manifestPaths.entries()) {
      const original = shared[index]!;
      if (
        !original.equals(readFileSync(join(scratch, file))) ||
        !original.equals(readFileSync(join(root, file)))
      ) {
        throw new Error(
          `Fleet shared manifest changed (${file}). Run node art/build.ts fleet to reconcile shared rows before refreshing the Fleet receipt.`,
        );
      }
    }
    // Validate every candidate before promoting any dedicated output.
    for (const file of paths.fleet) readFileSync(join(scratch, file));
    for (const file of paths.fleet) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      copyFileSync(join(scratch, file), join(root, file));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function fleetPhase(): CommandOptions {
  return {
    check: { paths: paths.fleet },
    sets: {
      fleet: {
        build: buildFleet,
        derivedInput: { paths: manifestPaths, read: fleetManifestInput },
        inputs,
        outputs: paths.fleet,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...manifestPaths],
      manifest: "art/fleet-fingerprints.json",
      sharedInputs,
    },
  };
}

if (import.meta.main) process.exitCode = await buildCommand(fleetPhase(), process.argv.slice(2));
