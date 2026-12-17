import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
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

import { collectUiStrings, uiStringsExport } from "../tools/ui-strings-collect.ts";
import { backdropPhase } from "./backdrop-check.ts";
import { asteroidsPhase, checkAsteroidsManifestLinks } from "./check-asteroids.ts";
import { galaxiesPhase } from "./check-galaxies.ts";
import paths from "./build-paths.json" with { type: "json" };
import { fleetPhase } from "./fleet-check.ts";
import { jumpPhase } from "./jump-check.ts";
import { portraitsPhase } from "./portraits-check.ts";
import { shipPhase } from "./ship-check.ts";
import { storyPhase } from "./story-check.ts";
import { storyCompositionsPhase } from "./story-compositions-check.ts";
import { GALAXIES, manifestUrl, readManifest } from "./tools/manifest.ts";
import { validatePhases } from "./tools/validate-report.ts";
import { uiBuildPhase } from "./ui-build-phase.ts";
import { weaponsPhase } from "./weapons-check.ts";
import { verifySharedArt, worldPhase } from "./world-check.ts";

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
    run("art/tools/story-composition-rows.ts", join(candidate, "story-compositions.json"));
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

let freshManifests = false;

function buildGalaxies() {
  if ((["core", ...GALAXIES] as const).some((id) => !existsSync(`public${manifestUrl(id)}`))) {
    run("art/tools/core-manifest-seed.ts", "--initialize");
    run("art/tools/retained-portrait-seed.ts");
    freshManifests = true;
  }
  run("art/tools/galaxies.ts");
}

function buildFleet() {
  run("art/tools/fleet.ts");
  run("art/tools/core-manifest-seed.ts", "--ore-nugget");
  run("art/tools/heavies.ts");
  run("art/tools/hostile-stations.ts");
}

const sets = {
  galaxies: { build: buildGalaxies, outputs: paths.galaxies },
  ship: { build: tools("ship", "ship-retro-jets"), outputs: paths.ship },
  jump: { build: tools("quantum-jump"), outputs: paths.jump },
  "app-icon": { build: tools("app-icon"), outputs: paths["app-icon"] },
  fleet: { build: buildFleet, outputs: paths.fleet },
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
      "packed-cast-seed",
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
    build: () => {
      if (freshManifests && fullBuild) run("art/tools/finalize-manifests.ts");
      buildFonts();
    },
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

// Commit a receipt only for groups with verified fresh output parity. Each phase has
// separate scan roots so the font collector can read the finished Art JSON from other phases.
const appIconInputs = [
  "art/tools/app-icon.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/palette.ts",
  "art/tools/projection.ts",
  "art/tools/ship-jet-layers.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-plume.ts",
  "art/tools/ship-raster.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "public/art/space-palette.json",
  "src/model/shipHeadingContract.ts",
];
const controlInputs = [
  ".prettierrc",
  "art/sources/chibi-controls",
  "art/tools/controls.ts",
  "art/tools/sprite-sheet.ts",
];
const retroJetInputs = [
  "art/tools/oklab.ts",
  "art/tools/projection.ts",
  "art/tools/ship-jet-layers.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-retro-jets.ts",
  "art/tools/ship-surface.ts",
  "src/model/shipHeadingContract.ts",
];
const retroJetOutputs = ["public/art/ship-retro-jets.json"];
const titleInputs = [
  "art/tools/aboard-title-ship.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/palette.ts",
  "art/tools/projection.ts",
  "art/tools/ship-jet-layers.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-surface.ts",
  "art/tools/svg-text.ts",
  "art/tools/title-screen.ts",
  "public/art/space-palette.json",
  "src/model/shipHeadingContract.ts",
];
const coreManifest = "public/art/manifest.json";
const fontInputs = [
  "art/sources/fonts/liberation",
  "art/tools/ui-fonts.ts",
  "tools/ui-strings-collect.ts",
  "tools/ui-strings.ts",
];
const fontTextInputs = [
  "src",
  "pages/play/index.html",
  "package.json",
  ...Object.values(paths)
    .flat()
    .filter((path) => path.startsWith("public/art/") && path.endsWith(".json")),
];
const sharedInputs = [".nvmrc", "art/build.ts", "package-lock.json"];

function fontGlyphs(): string {
  // Match the font producer's safety characters and Art Kit's control filtering.
  const wanted = new Set([...Array.from({ length: 95 }, (_, index) => index + 0x20), 0xa0]);
  for (const { text } of uiStringsExport(collectUiStrings(root)).strings) {
    for (const character of text) {
      const code = character.codePointAt(0)!;
      if (code >= 0x20 && (code < 0x7f || code >= 0xa0)) wanted.add(code);
    }
  }
  return JSON.stringify([...wanted].sort((a, b) => a - b));
}

const previewSources = [
  "art/tools/galaxy-previews.ts",
  "art/tools/manifest.ts",
  "art/tools/oklab.ts",
  "art/tools/paint.ts",
  "art/tools/projection.ts",
  "art/tools/ship-model.ts",
  "art/tools/ship-paths.ts",
  "art/tools/ship-surface.ts",
  "art/tools/silhouette.ts",
  "src/model/shipHeadingContract.ts",
];
async function previewPhase() {
  const { previewInput } = await import("./tools/galaxy-previews.ts");
  const previewSets = Object.fromEntries(
    GALAXIES.map(
      (galaxy) =>
        [
          galaxy,
          {
            build: () => run("art/tools/galaxy-previews.ts", galaxy),
            derivedInput: previewInput(galaxy),
            inputs: previewSources,
            outputs: paths.previews.filter(
              (path) =>
                path.endsWith(`/card-${galaxy}.png`) || path.endsWith(`/card-${galaxy}-locked.png`),
            ),
          },
        ] as const,
    ),
  ) satisfies BuildSets;

  return {
    check: { paths: ["public/art/previews"] },
    sets: previewSets,
    validation: {
      inputPaths: [
        ...new Set([
          ...sharedInputs,
          ...previewSources,
          ...Object.values(previewSets).flatMap(({ derivedInput }) => derivedInput.paths),
        ]),
      ],
      manifest: "art/preview-fingerprints.json",
      sharedInputs,
    },
  };
}

const args = process.argv.slice(2);
const [mode, phase] = args;

const phases = {
  world: worldPhase(sharedInputs),
  galaxies: galaxiesPhase(sharedInputs, phase === "galaxies" && mode === "--regenerate-all"),
  fleet: fleetPhase(),
  asteroids: asteroidsPhase(phase === "asteroids" && mode === "--regenerate-all"),
  weapons: weaponsPhase(),
  ship: shipPhase(sharedInputs),
  story: storyPhase(sharedInputs),
  backdrop: backdropPhase(sharedInputs),
  portraits: portraitsPhase(sharedInputs),
  "story-compositions": storyCompositionsPhase(sharedInputs),
  "app-icon": {
    check: { paths: ["public/art/app-icon", "art/review/app-icon-contact-sheet.png"] },
    sets: { "app-icon": { ...sets["app-icon"], inputs: appIconInputs } },
    validation: {
      inputPaths: [...sharedInputs, ...appIconInputs],
      manifest: "art/app-icon-fingerprints.json",
      sharedInputs,
    },
  },
  controls: {
    check: { paths: paths.controls },
    sets: { controls: { ...sets.controls, inputs: controlInputs } },
    validation: {
      inputPaths: [...sharedInputs, ...controlInputs],
      manifest: "art/control-fingerprints.json",
      sharedInputs,
    },
  },
  "ship-retro-jets": {
    check: { paths: retroJetOutputs },
    sets: {
      "ship-retro-jets": {
        build: tools("ship-retro-jets"),
        inputs: retroJetInputs,
        outputs: retroJetOutputs,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...retroJetInputs],
      manifest: "art/ship-retro-jets-fingerprints.json",
      sharedInputs,
    },
  },
  title: {
    check: { paths: paths.title },
    sets: {
      title: {
        build: () =>
          runNode(
            { ...process.env, ADA_ART_INSTALLED_TITLE: installedTitle },
            "art/tools/title-screen.ts",
            "--files-only",
          ),
        derivedInput: {
          paths: [coreManifest],
          read: () => {
            const { assets, titleScreen } = readManifest("core");
            return JSON.stringify({
              assets: assets.filter(({ id }) => id.startsWith("title-")),
              titleScreen,
            });
          },
        },
        inputs: titleInputs,
        outputs: paths.title,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...titleInputs, coreManifest],
      manifest: "art/title-fingerprints.json",
      sharedInputs,
    },
  },
  jump: jumpPhase(sharedInputs),
  ui: uiBuildPhase(buildUi),
  fonts: {
    check: { paths: paths.fonts },
    // Finish all Art changes before this phase reads their finished metadata.
    sets: {
      fonts: {
        build: sets.fonts.build,
        derivedInput: { paths: fontTextInputs, read: fontGlyphs },
        inputs: fontInputs,
        outputs: paths.fonts,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...fontInputs, ...fontTextInputs],
      manifest: "art/font-fingerprints.json",
      sharedInputs,
    },
  },
} as const;

const usage = [
  "Usage: node art/build.ts [--check] [SET...] | --check-inventory | --validate",
  "       node art/build.ts (--plan | --regenerate | --regenerate-all) (app-icon | controls | galaxies | fleet | asteroids | weapons | ship | ship-retro-jets | story | story-compositions | previews | title | backdrop | portraits | world | jump | ui | fonts)",
].join("\n");
// Art Kit moves declared outputs aside before running the title producer.
const installedTitle =
  phase === "title" && (mode === "--regenerate" || mode === "--regenerate-all")
    ? existsSync("public/art/title-screen.json")
      ? readFileSync("public/art/title-screen.json", "utf8")
      : ""
    : undefined;
const fullBuild = args.length === 0 || (mode === "--check" && args.length === 1);
if (mode === "--check-inventory" && args.length === 1) {
  buildOrder(sets);
  checkInventory();
} else if (mode === "--validate" && args.length === 1) {
  buildOrder(sets);
  checkInventory();
  checkAsteroidsManifestLinks();
  verifySharedArt();
  process.exitCode = await validatePhases(
    { error: console.error, log: console.log },
    async (output, name) =>
      buildCommand(
        {
          ...(name === "previews" ? await previewPhase() : phases[name as keyof typeof phases]),
          ...output,
        },
        [mode],
      ),
    [...Object.keys(phases), "previews"],
  );
} else if (mode === "--plan" || mode === "--regenerate" || mode === "--regenerate-all") {
  if (
    args.length !== 2 ||
    (phase !== "app-icon" &&
      phase !== "controls" &&
      phase !== "galaxies" &&
      phase !== "fleet" &&
      phase !== "asteroids" &&
      phase !== "weapons" &&
      phase !== "ship" &&
      phase !== "story" &&
      phase !== "previews" &&
      phase !== "title" &&
      phase !== "ship-retro-jets" &&
      phase !== "story-compositions" &&
      phase !== "backdrop" &&
      phase !== "portraits" &&
      phase !== "world" &&
      phase !== "jump" &&
      phase !== "ui" &&
      phase !== "fonts")
  ) {
    console.error(usage);
    process.exitCode = 2;
  } else {
    process.exitCode = await buildCommand(
      phase === "previews" ? await previewPhase() : phases[phase],
      [mode],
    );
  }
} else {
  if (mode === "--check") checkInventory();
  process.exitCode = await buildCommand(
    {
      sets,
      strictOrder: true,
      check: {
        paths: checkPaths,
        outputs: true,
        static: paths.static,
      },
      usage,
    },
    args,
  );
  if (process.exitCode === 0 && fullBuild) {
    run("art/tools/core-manifest-seed.ts", "--check");
  }
}
