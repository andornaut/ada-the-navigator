import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { buildCommand } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const producers = ["art/tools/asteroids.ts", "art/tools/ore-field.ts"];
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
  "art/tools/svg-text.ts",
  "package-lock.json",
  "public/art/galaxies.json",
  "public/art/space-palette.json",
  "src/model/shipHeadingContract.ts",
];
const outputs = paths.asteroids;
const receipt = "art/asteroid-fingerprints.json";
const command = process.argv.slice(2);
const manifests = (["core", ...GALAXIES] as const).map((id) => `public${manifestUrl(id)}`);
const metadata = ["public/art/asteroids.json", "public/art/cartwheel/ore-field.json"];
if (
  readManifest("core").asteroids !== "/art/asteroids.json" ||
  readManifest("cartwheel").oreField !== "/art/cartwheel/ore-field.json"
) {
  throw new Error("An Asteroids manifest link is stale. Rebuild the full Art graph.");
}
for (const id of GALAXIES) {
  readManifest(id);
}

const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
// A routine repair must reproduce the previously checked metadata, even when the installed
// file is missing. After full graph recovery, --regenerate-all qualifies the installed version.
const expected =
  existsSync(receipt) && command[0] !== "--regenerate-all"
    ? (JSON.parse(readFileSync(receipt, "utf8")) as { outputs: Record<string, string> }).outputs
    : Object.fromEntries(metadata.map((file) => [file, hash(file)]));

function build() {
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

process.exitCode = await buildCommand(
  {
    sets: { asteroids: { build, inputs, outputs } },
    check: { paths: outputs },
    validation: { inputPaths: inputs, manifest: receipt },
  },
  command,
);
