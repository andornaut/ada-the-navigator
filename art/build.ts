import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildCommand, buildOrder, type BuildSets } from "@andornaut/art-kit/build/build";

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

const checkPaths = ["public/art", "art/review", "art/fleet-tops.json", "art/polish-rows.json"];

function checkInventory() {
  const claimed = new Set<string>();
  for (const file of [...Object.values(sets).flatMap(({ outputs }) => outputs), ...paths.static]) {
    if (claimed.has(file)) throw new Error(`Art inventory has multiple claims for ${file}`);
    claimed.add(file);
  }

  const actual = new Set<string>();
  for (const path of checkPaths) {
    const stat = lstatSync(path);
    if (stat.isFile()) {
      actual.add(path);
      continue;
    }
    if (!stat.isDirectory())
      throw new Error(`Art inventory expected a regular file or directory: ${path}`);
    for (const entry of readdirSync(path, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isDirectory()) continue;
      const file = join(entry.parentPath, entry.name);
      if (!entry.isFile()) throw new Error(`Art inventory expected a regular file: ${file}`);
      actual.add(file);
    }
  }

  const problems = [
    ...[...claimed]
      .filter((file) => !actual.has(file))
      .sort()
      .map((file) => `missing ${file}`),
    ...[...actual]
      .filter((file) => !claimed.has(file))
      .sort()
      .map((file) => `unclaimed ${file}`),
  ];
  if (problems.length)
    throw new Error(`Art inventory differs from build-paths.json:\n${problems.join("\n")}`);
  for (const file of actual) {
    if (lstatSync(file).size === 0)
      throw new Error(`Art inventory contains an empty file: ${file}`);
    if (file.endsWith(".json")) {
      try {
        JSON.parse(readFileSync(file, "utf8"));
      } catch (cause) {
        throw new Error(`Invalid shipped art JSON: ${file}`, { cause });
      }
    }
  }
  console.log(`Art inventory: ${actual.size} nonempty files claimed once; JSON parses`);
}

const args = process.argv.slice(2);
const inventoryOnly = args.length === 1 && args[0] === "--check-inventory";
if (inventoryOnly) buildOrder(sets);
if (inventoryOnly || args[0] === "--check") checkInventory();

if (!inventoryOnly) {
  process.exitCode = await buildCommand(
    {
      sets,
      strictOrder: true,
      check: {
        paths: checkPaths,
        outputs: true,
        static: paths.static,
      },
      usage: "Usage: node art/build.ts [--check] [SET...] | --check-inventory",
    },
    args,
  );
}
