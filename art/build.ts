import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildCommand, type BuildSets } from "@andornaut/art-kit/build/build";

import paths from "./build-paths.json" with { type: "json" };

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);

function runNode(environment: NodeJS.ProcessEnv, script: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [script, ...args], {
    env: environment,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.signal || result.status !== 0) {
    throw new Error(`${script} failed (${result.signal ?? result.status})`);
  }
}

const run = (script: string, ...args: string[]) => runNode(process.env, script, ...args);

const tools =
  (...names: string[]) =>
  () => {
    for (const name of names) run(`art/tools/${name}.ts`);
  };

function buildStoryCompositions() {
  const candidate = mkdtempSync(join(tmpdir(), "ada-story-"));
  try {
    run("art/tools/story-compositions.ts", candidate);
    for (const file of paths["story-compositions"]) {
      mkdirSync(dirname(file), { recursive: true });
      copyFileSync(join(candidate, file.slice("public/art/".length)), file);
    }
  } finally {
    rmSync(candidate, { recursive: true, force: true });
  }
}

function buildUi() {
  const directory = mkdtempSync(join(tmpdir(), "ada-ui-"));
  try {
    const environment = {
      ...process.env,
      ADA_ART_UI_SCRATCH: pathToFileURL(directory + "/").href,
    };
    for (const name of [
      "hud-discs",
      "control-glyphs-svg",
      "no-entry-glyph",
      "settings-icons",
      "weapon-icons",
      "shared-resource-svg",
      "currency-svg",
      "jobs-projects-svg",
      "shop-equipment-svg",
      "map-icons",
      "rock",
      "shop-icons",
    ]) {
      runNode(environment, `art/tools/${name}.ts`);
    }

    const sheets = join(directory, "sheets");
    runNode(environment, "art/tools/ui-icon-sheets.ts", "--out", sheets);
    const files = paths.ui
      .filter((file) => file.startsWith("public/art/ui/icons/icons-"))
      .map((file) => file.slice("public/art/ui/icons/".length));
    if (readdirSync(sheets).sort().join("\n") !== [...files].sort().join("\n")) {
      throw new Error("Packed UI icon sheets differ from the declared output paths");
    }
    for (const file of files) {
      copyFileSync(join(sheets, file), join("public/art/ui/icons", file));
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function buildFonts() {
  const directory = mkdtempSync(join(tmpdir(), "ada-fonts-"));
  try {
    const strings = join(directory, "ui-strings.json");
    run("tools/ui-strings.ts", strings);
    run("art/tools/ui-fonts.ts", "--strings", strings);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const sets = {
  galaxies: { build: tools("galaxies"), outputs: paths.galaxies },
  ship: { build: tools("ship", "ship-retro-jets"), outputs: paths.ship },
  jump: { build: tools("quantum-jump"), outputs: paths.jump },
  "app-icon": { build: tools("app-icon"), outputs: paths["app-icon"] },
  fleet: { build: tools("fleet", "heavies", "hostile-stations"), outputs: paths.fleet },
  asteroids: {
    build: tools("asteroids", "ore-field"),
    needs: ["galaxies"],
    outputs: paths.asteroids,
  },
  weapons: {
    build: tools("weapon-solids", "enemy-weapons", "destruction", "resource-pickups"),
    needs: ["galaxies"],
    outputs: paths.weapons,
  },
  title: { build: tools("title-screen"), outputs: paths.title },
  world: {
    build: tools(
      "stations",
      "friendly",
      "cartwheel-props",
      "whirlpool",
      "needle-channels",
      "needle-sky",
      "job-art",
      "allies",
      "aboard",
    ),
    needs: ["asteroids", "fleet", "ship", "title", "weapons"],
    outputs: paths.world,
  },
  backdrop: {
    build: tools("haze", "backdrop-decorations", "backdrop"),
    needs: ["world"],
    outputs: paths.backdrop,
  },
  story: {
    build: tools("route-sky", "storybook", "household-cats"),
    needs: ["galaxies"],
    outputs: paths.story,
  },
  "story-compositions": {
    build: buildStoryCompositions,
    needs: ["story"],
    outputs: paths["story-compositions"],
  },
  portraits: {
    build: tools(
      "portraits",
      "sunflower-portraits",
      "cartwheel-portraits",
      "whirlpool-portraits",
      "andromeda-portraits",
      "needle-portraits",
      "phantom-portraits",
    ),
    outputs: paths.portraits,
  },
  previews: { build: tools("galaxy-previews"), needs: ["world"], outputs: paths.previews },
  controls: {
    build: () => run("art/tools/controls.ts", "art/sources/chibi-controls"),
    outputs: paths.controls,
  },
  ui: { build: buildUi, needs: ["world"], outputs: paths.ui },
  fonts: {
    build: buildFonts,
    needs: ["backdrop", "controls", "jump", "portraits", "previews", "story-compositions", "ui"],
    outputs: paths.fonts,
  },
} satisfies BuildSets;

process.exitCode = await buildCommand(
  {
    sets,
    strictOrder: true,
    check: {
      paths: ["public/art", "art/review", "art/fleet-tops.json", "art/polish-rows.json"],
      outputs: true,
      static: paths.static,
    },
    usage: "Usage: node art/build.ts [--check] [SET...]",
  },
  process.argv.slice(2),
);
