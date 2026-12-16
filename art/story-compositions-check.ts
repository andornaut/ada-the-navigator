import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import paths from "./build-paths.json" with { type: "json" };
import { registerStoryCompositions, storyRegistration } from "./tools/story-composition-rows.ts";
import { buildStoryCompositions } from "./tools/story-compositions.ts";

const outputs = paths["story-compositions"];
const core = "public/art/manifest.json";
const inputs = [
  "art/build-paths.json",
  "art/story-compositions-check.ts",
  "art/sources/archie",
  "art/sources/story",
  "art/sources/story-reference.json",
  "art/sources/story-overnight.json",
  "art/sources/face-walker-ada.png",
  "art/sources/walker-ada-idle.png",
  "art/tools/ada-sprites.ts",
  "art/tools/family-sprites.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/pixel-community-garden.ts",
  "art/tools/pixel-concert-hall.ts",
  "art/tools/pixel-grandma-garden.ts",
  "art/tools/pixel-house.ts",
  "art/tools/pixel-outdoor.ts",
  "art/tools/pixel-park.ts",
  "art/tools/pixel-scene.ts",
  "art/tools/pixel-scenes.ts",
  "art/tools/pixel-school-hallway.ts",
  "art/tools/pixel-schoolyard.ts",
  "art/tools/projection.ts",
  "art/tools/story-composition-rows.ts",
  "art/tools/story-compositions.ts",
  "src/model/shipHeadingContract.ts",
];

async function build() {
  console.log("build story-compositions");
  const scratch = mkdtempSync(join(tmpdir(), "ada-story-check-"));
  try {
    await buildStoryCompositions(scratch);
    registerStoryCompositions(join(scratch, "story-compositions.json"), true);
    const files = outputs.map((target) => ({
      target,
      candidate: join(scratch, target.slice("public/art/".length)),
    }));
    for (const { candidate } of files) {
      if (!statSync(candidate).isFile()) throw new Error(`Missing story output: ${candidate}`);
    }
    for (const { candidate, target } of files) {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(candidate, target);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function storyCompositionsPhase(sharedInputs: readonly string[]) {
  return {
    check: { paths: outputs },
    sets: {
      "story-compositions": {
        build,
        derivedInput: { paths: [core], read: () => JSON.stringify(storyRegistration()) },
        inputs,
        outputs,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...inputs, core],
      manifest: "art/story-compositions-fingerprints.json",
      sharedInputs,
    },
  };
}
