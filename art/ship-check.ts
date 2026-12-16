import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const producer = "art/tools/ship.ts";
const aboard = "art/tools/aboard.ts";
const corePath = "public/art/manifest.json";
const materials = "public/art/ship-materials.json";
const galaxyPaths = GALAXIES.map((galaxy) => `public/art/${galaxy}/manifest.json`);
const coreInputs = [corePath, ...galaxyPaths];
const outputs = paths.ship.filter(
  (file) => file !== materials && file !== "public/art/ship-retro-jets.json",
);
const inputs = [
  ".prettierrc",
  "art/build-paths.json",
  "art/ship-check.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/projection.ts",
  "art/tools/ship-forward-flight.ts",
  "art/tools/ship-jet-layers.ts",
  "art/tools/ship-material-geometry.ts",
  "art/tools/ship-materials.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-plume.ts",
  "art/tools/ship-poses.ts",
  "art/tools/ship-surface.ts",
  "art/tools/ship.ts",
  "art/tools/silhouette.ts",
  "package.json",
  "src/model/shipHeadingContract.ts",
];

const ownsRow = ({ id }: { id: string }) => id === "ship" || id.startsWith("ship-");

function sharedShipInput(): string {
  const core = readManifest("core");
  return JSON.stringify({
    rows: core.assets.filter(ownsRow),
    shipForwardFlight: core.shipForwardFlight,
    shipHeadings: core.shipHeadings,
    shipNose: core.shipNose,
    shipMaterials: core.shipMaterials,
    galaxyRows: GALAXIES.map((galaxy) => readManifest(galaxy).assets.filter(ownsRow)),
  });
}

function buildShip(): void {
  for (const galaxy of GALAXIES) {
    const stray = readManifest(galaxy).assets.find(ownsRow);
    if (stray) {
      throw new Error(
        `Ship row ${stray.id} belongs in Core. Repair the ${galaxy} manifest before regenerating ship art.`,
      );
    }
  }
  const scratch = mkdtempSync(join(tmpdir(), "ada-ship-"));
  try {
    // Aboard loads the model barrel and shipped art. Its inputs belong to World.
    for (const file of [".prettierrc", "package.json", "art/tools", "public/art", "src"]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      cpSync(join(root, file), destination, { recursive: true });
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    execFileSync(process.execPath, [producer], { cwd: scratch, stdio: "inherit" });

    for (const file of [...coreInputs, materials]) {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(scratch, file)))) {
        throw new Error(
          `Ship changes shared art (${file}). Run node art/build.ts ship jump title app-icon, then refresh the affected receipts.`,
        );
      }
    }
    try {
      execFileSync(process.execPath, [aboard, "--verify"], { cwd: scratch, stdio: "inherit" });
    } catch (cause) {
      throw new Error(
        "Aboard verification failed. Run node art/build.ts ship jump title app-icon, then refresh the affected receipts.",
        { cause },
      );
    }
    for (const file of outputs) {
      copyFileSync(join(scratch, file), join(root, file));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function shipPhase(sharedInputs: readonly string[]): CommandOptions {
  return {
    check: { paths: outputs },
    sets: {
      ship: {
        build: buildShip,
        derivedInput: { paths: coreInputs, read: sharedShipInput },
        inputs: [...inputs, materials],
        outputs,
      },
    },
    validation: {
      inputPaths: [...new Set([...sharedInputs, ...inputs, ...coreInputs, materials])],
      manifest: "art/ship-fingerprints.json",
      sharedInputs,
    },
  };
}
