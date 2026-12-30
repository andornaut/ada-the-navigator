import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const producers = ["art/tools/asteroids.ts", "art/tools/ore-field.ts", "art/tools/ore-dust.ts"];
const inputs = [
  ".nvmrc",
  ".prettierignore",
  ".prettierrc",
  "art/build-paths.json",
  "art/check-asteroids.ts",
  ...producers,
  "art/sources/asteroid-packing.json",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/ore.ts",
  "art/tools/projection.ts",
  "art/tools/silhouette.ts",
  "package-lock.json",
  "public/art/galaxies.json",
  "public/art/space-palette.json",
  "src/lib/svgText.ts",
  "src/model/shipHeadingContract.ts",
];
const outputs = paths.asteroids;
const receipt = "art/asteroid-fingerprints.json";
const manifests = (["core", ...GALAXIES] as const).map((id) => `public${manifestUrl(id)}`);
const metadata = [
  "public/art/asteroids.json",
  "public/art/cartwheel/ore-field.json",
  "public/art/cartwheel/ore-dust.json",
];
const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

function checkManifestLinks(): void {
  if (
    readManifest("core").asteroids !== "/art/asteroids.json" ||
    readManifest("cartwheel").oreDust !== "/art/cartwheel/ore-dust.json" ||
    readManifest("cartwheel").oreField !== "/art/cartwheel/ore-field.json"
  ) {
    throw new Error("An Asteroids manifest link is stale. Rebuild the full Art graph.");
  }
  for (const id of GALAXIES) readManifest(id);
}

function build(expected: Readonly<Record<string, string>>) {
  checkManifestLinks();
  const stage = mkdtempSync(join(tmpdir(), "ada-asteroids-"));
  try {
    const seeds = [...inputs, ...manifests];
    for (const file of seeds) {
      const target = join(stage, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file, target);
    }
    symlinkSync(resolve("node_modules"), join(stage, "node_modules"), "dir");
    for (const producer of producers) {
      execFileSync(process.execPath, [producer], { cwd: stage, stdio: "inherit" });
    }
    const allowed = new Set([...seeds, ...outputs]);
    for (const entry of readdirSync(join(stage, "public/art"), {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isDirectory()) continue;
      const file = relative(stage, join(entry.parentPath, entry.name));
      if (!entry.isFile() || !allowed.has(file))
        throw new Error(`Unexpected Asteroids output ${file}`);
    }
    for (const manifest of manifests) {
      if (!readFileSync(join(stage, manifest)).equals(readFileSync(manifest))) {
        throw new Error(`Asteroids changed ${manifest}. Rebuild the full Art graph.`);
      }
    }
    for (const file of metadata) {
      if (hash(join(stage, file)) !== expected[file]) {
        throw new Error(
          `Asteroids metadata changed at ${file}. Rebuild the full Art graph before resealing.`,
        );
      }
    }
    for (const file of outputs) copyFileSync(join(stage, file), file);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

export function asteroidsPhase(recover = false): CommandOptions {
  // Read installed metadata before Art Kit sets outputs aside during receipt recovery.
  const expected = recover
    ? Object.fromEntries(metadata.map((file) => [file, hash(file)]))
    : undefined;
  return {
    sets: {
      asteroids: {
        build: () =>
          build(
            expected ??
              (
                JSON.parse(readFileSync(receipt, "utf8")) as {
                  outputs: Record<string, string>;
                }
              ).outputs,
          ),
        inputs,
        outputs,
      },
    },
    check: { paths: outputs },
    validation: { inputPaths: inputs, manifest: receipt },
  };
}

export { checkManifestLinks as checkAsteroidsManifestLinks };
