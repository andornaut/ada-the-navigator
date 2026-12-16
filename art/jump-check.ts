import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const producer = "art/tools/quantum-jump.ts";
const corePath = "public/art/manifest.json";
const materials = "public/art/ship-materials.json";
const galaxyPaths = GALAXIES.map((galaxy) => `public/art/${galaxy}/manifest.json`);
const coreInputs = [corePath, ...galaxyPaths];
const inputs = [
  ".prettierrc",
  "art/build-paths.json",
  "art/jump-check.ts",
  "art/tools/cinematic-warp-current.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/palette.ts",
  "art/tools/projection.ts",
  producer,
  "art/tools/shimmer.ts",
  "art/tools/ship-jet-layers.ts",
  "art/tools/ship-jet-svg.ts",
  "art/tools/ship-material-geometry.ts",
  "art/tools/ship-materials.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-plume.ts",
  "art/tools/ship-poses.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "package.json",
  "public/art/space-palette.json",
  "src/art/jetGeometry.ts",
  "src/model/shipHeadingContract.ts",
];

const ownsRow = ({ id }: { id: string }) =>
  id.startsWith("quantum-jump") || id === "cinematic-warp-current";

function sharedJumpInput(): string {
  const core = readManifest("core");
  return JSON.stringify({
    rows: core.assets.filter(ownsRow),
    quantumJump: core.quantumJump,
    shipMaterials: core.shipMaterials,
    galaxyRows: GALAXIES.map((galaxy) => readManifest(galaxy).assets.filter(ownsRow)),
  });
}

function buildJump(): void {
  for (const galaxy of GALAXIES) {
    const stray = readManifest(galaxy).assets.find(ownsRow);
    if (stray) {
      throw new Error(
        `Jump row ${stray.id} belongs in Core. Repair the ${galaxy} manifest before regenerating jump art.`,
      );
    }
  }
  const scratch = mkdtempSync(join(tmpdir(), "ada-jump-"));
  try {
    for (const file of [...inputs, ...coreInputs, materials]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(root, file), destination);
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    execFileSync(process.execPath, [producer], { cwd: scratch, stdio: "inherit" });

    for (const file of [...coreInputs, materials]) {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(scratch, file)))) {
        throw new Error(
          `Jump changes shared art (${file}). Run node art/build.ts jump, then node art/build.ts --regenerate-all jump.`,
        );
      }
    }
    for (const file of paths.jump) {
      copyFileSync(join(scratch, file), join(root, file));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function jumpPhase(sharedInputs: readonly string[]): CommandOptions {
  return {
    check: { paths: paths.jump },
    sets: {
      jump: {
        build: buildJump,
        derivedInput: { paths: coreInputs, read: sharedJumpInput },
        inputs: [...inputs, materials],
        outputs: paths.jump,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...coreInputs, materials],
      manifest: "art/jump-fingerprints.json",
      sharedInputs,
    },
  };
}
