import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import paths from "./build-paths.json" with { type: "json" };
import placement from "./sources/packed-cast-placement.json" with { type: "json" };
import retained from "./sources/retained-portrait-input.json" with { type: "json" };
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";

const producers = ["portraits", "packed-cast-seed", ...GALAXIES.map((home) => `${home}-portraits`)];
const sources = [
  ...producers.map((name) => `art/tools/${name}.ts`),
  "art/tools/bust-sheets.ts",
  "art/tools/bust.ts",
  "art/tools/cast-portrait-pages.ts",
  "art/tools/core-busts.ts",
  "art/tools/manifest.ts",
  "art/tools/paint.ts",
  "art/tools/penny-portrait.ts",
  "art/tools/projection.ts",
  "art/tools/sprite-sheet.ts",
  "art/sources/admiral-archie-neutral.png",
  "art/sources/face-dog-penny.png",
  "art/sources/packed-cast-placement.json",
  "art/sources/portraits",
  "src/data",
  "src/model/shipHeadingContract.ts",
];
const authored = [...retained.core, ...retained.andromeda].map(({ path }) => "public" + path);
const inputs = [
  "art/build-paths.json",
  "art/portraits-check.ts",
  "art/sources/retained-portrait-input.json",
  ...sources,
  ...authored,
];
const homes = ["core", ...GALAXIES] as const;
const manifests = homes.map((home) => "public" + manifestUrl(home));

function registration() {
  return JSON.stringify(
    homes.map((home) => {
      const { assets } = readManifest(home);
      const ids = new Set(
        home === "core"
          ? retained.core.map(({ id }) => id)
          : placement[home].flatMap(({ before, ids }) => [before, ...ids]),
      );
      return assets.flatMap((row, index) =>
        ids.has(row.id) || (home === "core" && /-portrait(?:-compact)?$/.test(row.id))
          ? [{ row, next: assets[index + 1]?.id }]
          : [],
      );
    }),
  );
}

function build() {
  console.log("build portraits");
  const scratch = mkdtempSync(join(tmpdir(), "ada-portrait-check-"));
  try {
    const shared = [...manifests, ...authored];
    for (const path of [...sources, ...shared]) {
      const target = join(scratch, path);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(path, target, { recursive: true });
    }
    symlinkSync(resolve("node_modules"), join(scratch, "node_modules"), "dir");
    for (const name of producers) {
      execFileSync(process.execPath, [`art/tools/${name}.ts`], { cwd: scratch, stdio: "inherit" });
    }
    for (const path of shared) {
      if (!readFileSync(join(scratch, path)).equals(readFileSync(path))) {
        throw new Error(`Portrait rebuild changes ${path}. Run the aggregate portraits art build.`);
      }
    }
    const actual = readdirSync(join(scratch, "public/art"), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(scratch, join(entry.parentPath, entry.name)))
      .sort();
    const expected = [...shared, ...paths.portraits].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error("Staged portrait output paths differ from art/build-paths.json");
    }
    for (const path of paths.portraits) {
      mkdirSync(dirname(path), { recursive: true });
      cpSync(join(scratch, path), path);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function portraitsPhase(sharedInputs: readonly string[]) {
  return {
    check: { paths: paths.portraits },
    sets: {
      portraits: {
        build,
        derivedInput: { paths: manifests, read: registration },
        inputs,
        outputs: paths.portraits,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...manifests],
      sharedInputs,
      manifest: "art/portraits-fingerprints.json",
    },
  };
}
