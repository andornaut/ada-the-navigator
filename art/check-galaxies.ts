import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const generator = "art/tools/galaxies.ts";
const inputs = [
  ".prettierignore",
  ".prettierrc",
  "art/check-galaxies.ts",
  generator,
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/projection.ts",
  "package.json",
  "public/art/space-palette.json",
  "src/model/shipHeadingContract.ts",
];
const output = "public/art/galaxies.json";
const receipt = "art/galaxies-fingerprints.json";
const manifests = (["core", ...GALAXIES] as const).map((id) => `public${manifestUrl(id)}`);

function galaxyLinks(): string {
  const core = readManifest("core");
  return JSON.stringify({ galaxyFields: core.galaxyFields, galaxies: core.galaxies });
}

function digest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function build(expected: string | undefined) {
  const core = readManifest("core");
  if (core.galaxyFields !== "/art/galaxies.json") {
    throw new Error("The Core galaxyFields link is stale. Rebuild the full Art graph.");
  }

  const stage = mkdtempSync(join(tmpdir(), "ada-galaxies-"));
  try {
    for (const file of [...inputs, ...manifests]) {
      const target = join(stage, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(root, file), target);
    }
    symlinkSync(join(root, "node_modules"), join(stage, "node_modules"), "dir");
    execFileSync(process.execPath, [generator], { cwd: stage, stdio: "inherit" });
    for (const manifest of manifests) {
      if (!readFileSync(join(stage, manifest)).equals(readFileSync(join(root, manifest)))) {
        throw new Error(`Galaxies changed ${manifest}. Rebuild the full Art graph.`);
      }
    }
    if (digest(readFileSync(join(stage, output))) !== expected) {
      throw new Error(
        "Galaxy fields changed. Rebuild the full Art graph, then run node art/build.ts --regenerate-all galaxies.",
      );
    }
    copyFileSync(join(stage, output), join(root, output));
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

export function galaxiesPhase(
  sharedInputs: readonly string[],
  resealInstalled = false,
): CommandOptions {
  // Explicit resealing compares the installed result of the aggregate rebuild. Normal repair
  // compares the existing receipt, even if Art Kit has moved a damaged output out of the way.
  const installed = resealInstalled ? digest(readFileSync(join(root, output))) : undefined;
  return {
    sets: {
      galaxies: {
        build: () => {
          const expected =
            installed ??
            (
              JSON.parse(readFileSync(join(root, receipt), "utf8")) as {
                outputs: Record<string, string>;
              }
            ).outputs[output];
          build(expected);
        },
        derivedInput: { paths: manifests, read: galaxyLinks },
        inputs,
        outputs: [output],
      },
    },
    check: { paths: [output] },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...manifests],
      manifest: receipt,
      sharedInputs,
    },
  };
}
