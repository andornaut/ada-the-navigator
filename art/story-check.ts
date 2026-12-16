import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CommandOptions } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };
import { GALAXIES, readManifest } from "./tools/manifest.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const corePath = "public/art/manifest.json";
const galaxyFields = "public/art/galaxies.json";
const galaxyPaths = GALAXIES.map((galaxy) => `public/art/${galaxy}/manifest.json`);
const manifests = [corePath, ...galaxyPaths];
const producers = [
  "art/tools/route-sky.ts",
  "art/tools/storybook.ts",
  "art/tools/household-cats.ts",
];
const inputs = [
  "art/build-paths.json",
  "art/story-check.ts",
  "art/sources/walker-ada-idle.png",
  "art/tools/ada-sprites.ts",
  "art/tools/family-sprites.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/projection.ts",
  ...producers,
  "package.json",
  "src/model/shipHeadingContract.ts",
];

const ownsRow = ({ id }: { id: string }) =>
  id.startsWith("route-") ||
  id.startsWith("household-") ||
  id === "story-ada-skywatch" ||
  id === "story-penny-sitting";

function storyInput(): string {
  const core = readManifest("core");
  const { galaxies } = JSON.parse(readFileSync(join(root, galaxyFields), "utf8")) as {
    galaxies: Record<string, { marker: string }>;
  };
  const markers = Object.fromEntries(
    Object.entries(galaxies).map(([id, { marker }]) => [id, marker]),
  );
  return JSON.stringify({
    routeMarkers: [
      markers.andromeda,
      markers.cartwheel,
      markers.needle,
      markers.phantom,
      markers.whirlpool,
    ],
    coreRows: core.assets.filter(ownsRow),
    coreGalaxies: core.galaxies,
    storyTransition: core.storyTransition,
    galaxyRows: GALAXIES.map((galaxy) => readManifest(galaxy).assets.filter(ownsRow)),
  });
}

function buildStory(): void {
  const core = readManifest("core");
  if (core.storyTransition !== "/art/story-transition.json") {
    throw new Error("Repair the Core storyTransition link before regenerating Story art.");
  }
  for (const galaxy of GALAXIES) {
    const stray = readManifest(galaxy).assets.find(ownsRow);
    if (stray) {
      throw new Error(`Story row ${stray.id} belongs in Core. Repair the ${galaxy} manifest.`);
    }
  }

  const scratch = mkdtempSync(join(tmpdir(), "ada-story-art-"));
  try {
    for (const file of [...inputs, galaxyFields, ...manifests]) {
      const destination = join(scratch, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(root, file), destination);
    }
    for (const output of paths.story) {
      mkdirSync(dirname(join(scratch, output)), { recursive: true });
    }
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"));
    for (const script of producers) {
      execFileSync(process.execPath, [script], { cwd: scratch, stdio: "inherit" });
    }

    for (const file of manifests) {
      if (!readFileSync(join(root, file)).equals(readFileSync(join(scratch, file)))) {
        throw new Error(
          `Story changes shared art (${file}). Run node art/build.ts story, then node art/build.ts --regenerate-all story.`,
        );
      }
    }
    for (const output of paths.story) {
      copyFileSync(join(scratch, output), join(root, output));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function storyPhase(sharedInputs: readonly string[]): CommandOptions {
  const derivedPaths = [galaxyFields, ...manifests];
  return {
    check: { paths: paths.story },
    sets: {
      story: {
        build: buildStory,
        derivedInput: { paths: derivedPaths, read: storyInput },
        inputs,
        outputs: paths.story,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, ...derivedPaths],
      manifest: "art/story-fingerprints.json",
      sharedInputs,
    },
  };
}
