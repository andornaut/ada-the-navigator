import { boundaryConfigs, IMPORT_X } from "@andornaut/game-kit/build/eslintBoundaries.mjs";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";

import { plugins, sourceRules, toolingRules } from "./eslint.config.base.mjs";
import { importLayerConfigs } from "./tools/eslint-import-layers.ts";

const SOURCE_FILES = ["src/**/*.ts"];
// The modules that draw with Phaser, under src/: the scene and the modules it delegates to.
// src/game/controls/index.ts builds the touch chrome as Phaser objects beside its input handling.
const PHASER_MODULES = [
  "game/camera/index",
  "game/chrome/index",
  "game/controls/index",
  "game/index",
  "game/phantom/allyJump",
  "game/phantom/index",
  "game/phantom/render",
  "game/phantom/song",
  "game/scene",
  "game/sceneAndromeda",
  "game/sceneAssets",
  "game/sceneBackdrop",
  "game/sceneEffects",
  "game/sceneEnemies",
  "game/sceneForwardJets",
  "game/sceneGuideLights",
  "game/sceneHud",
  "game/sceneJump",
  "game/sceneObjects",
  "game/sceneShared",
  "game/sceneSprites",
  "game/sceneUi",
  "game/sceneWorld",
];
const PHASER_MESSAGE =
  `Only src/entry/main.ts and the Phaser modules (${PHASER_MODULES.join(", ")}) may import ` +
  "Phaser, the kit's phaser/ modules or a Phaser module.";
const PHASER_FILES = [
  "src/entry/main.ts",
  ...PHASER_MODULES.flatMap((module) => [`src/${module}.ts`, `src/${module}.test.ts`]),
];
const TEST_FILES = ["src/**/*.test.ts", "src/testSetup.ts"];
// The Kit's Phaser test stubs, which load no Phaser: only tests import them.
const KIT_PHASER_STUBS = [
  "@andornaut/game-kit/test/phaser/loaderStub",
  "@andornaut/game-kit/test/phaser/sceneStub",
];

// The import boundaries, one row each: the files outside `except` may not import what `forbid`
// names. The model, data, layout, DOM interface and the rest of src/game/ stay free of Phaser, so
// they run in unit tests without a renderer; phaserModuleConfig keeps them free of the Phaser
// modules.
const BOUNDARIES = [
  {
    except: PHASER_FILES,
    forbid: {
      caseSensitive: true,
      regex: `^(?!(?:${KIT_PHASER_STUBS.join("|")})$)(?:.*/)?(?i:phaser)(?:/|$)`,
      message: PHASER_MESSAGE,
    },
  },
  {
    except: TEST_FILES,
    forbid: {
      group: ["**/testing", "**/testing/*", ...KIT_PHASER_STUBS],
      message: "Only tests may import test fixtures.",
    },
  },
];

// Production modules outside PHASER_FILES import no Phaser module, by resolved path, so a
// same-directory import is caught as well. Tests may import any module.
const phaserModuleConfig = {
  files: SOURCE_FILES,
  ignores: [...PHASER_FILES, ...TEST_FILES],
  rules: {
    "import-x/no-restricted-paths": [
      "error",
      {
        zones: [
          {
            from: PHASER_MODULES.map((module) => `./src/${module}.ts`),
            message: PHASER_MESSAGE,
            target: "./src",
          },
        ],
      },
    ],
  },
};

export default defineConfig(
  {
    // .claude/ and .worktrees/ hold agent and role worktrees: full copies of the repo that CI
    // never checks out.
    ignores: [
      ".claude/",
      ".cloudflare/",
      ".check-results/",
      ".worktrees/",
      ".wrangler/",
      "dist/",
      "node_modules/",
      "var/",
    ],
  },
  js.configs.recommended,
  ts.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: SOURCE_FILES, plugins, rules: sourceRules },
  {
    files: ["src/ui/layout/**/*.ts", "src/ui/map/layout/**/*.ts"],
    ignores: TEST_FILES,
    rules: {
      "no-restricted-globals": [
        "error",
        { checkGlobalObject: true, globals: ["document", "getComputedStyle", "window"] },
      ],
    },
  },
  {
    files: ["src/{data,lib,model}/**/*.ts"],
    ignores: TEST_FILES,
    rules: {
      "no-restricted-globals": [
        "error",
        {
          checkGlobalObject: true,
          globals: [
            { message: "Pass time into model decisions.", name: "Date" },
            { message: "Pass entropy into model decisions.", name: "crypto" },
            { message: "Pass saved state into model decisions.", name: "localStorage" },
            { message: "Pass time into model decisions.", name: "performance" },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        { message: "Use an injected or seeded stream.", object: "Math", property: "random" },
      ],
    },
  },
  {
    // Keep the Local Map's emitted module order when its shared UI dependencies are one level up.
    files: ["src/ui/map/mapScreen.ts"],
    rules: {
      "simple-import-sort/imports": [
        "error",
        {
          groups: [
            ["^\\u0000"],
            ["^node:"],
            ["^@?\\w"],
            ["^"],
            [
              "^\\.",
              "^\\./(?:layout/|mapChromeTree\\.ts$)",
              "^\\.\\./mapCloseAction\\.ts$",
              "^\\./",
              "^\\.\\./weapons\\.ts$",
            ],
          ],
        },
      ],
    },
  },
  ...boundaryConfigs(SOURCE_FILES, BOUNDARIES),
  phaserModuleConfig,
  ...importLayerConfigs(import.meta.dirname),
  { files: ["*.{ts,js,mjs}", "tools/**/*.{ts,js,mjs}"], plugins, rules: toolingRules },
  // No import cycles: a module in a cycle can run before what it imports has loaded. no-cycle
  // skips `import { type A }`, which verbatimModuleSyntax keeps as a module load, so that form is
  // written `import type { A }`, which loads nothing.
  {
    files: ["**/*.{ts,js,mjs}"],
    ...IMPORT_X,
    rules: {
      "@typescript-eslint/no-import-type-side-effects": "error",
      "import-x/no-cycle": "error",
      "import-x/extensions": ["error", "ignorePackages", { checkTypeImports: true }],
    },
  },
);
