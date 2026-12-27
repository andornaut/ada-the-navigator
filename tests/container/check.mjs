import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
} from "node:fs";

// The project's check recipes, in Archie's shape: Make launches the container, which runs a
// category here, and the native npm aliases call the same recipes in the current environment.
// - check: every category in CHECK_TASKS (lint, test and build), in order.
// - lint: typecheck, the hook proof (a scratch repository's pre-commit hook accepts and refuses
//   as it should) and lint-only.
// - typecheck: TypeScript alone, with no project code run, so it also runs in a plain Node
//   container: the game (tsconfig.json), then art/build.ts, the art tools and tools/ with Node
//   types (tsconfig.node.json).
// - lint-only: ShellCheck, then the pinned Prettier, ESLint and markdownlint npm scripts.
// - test: For unfiltered runs, check the art inventory first. Then run Vitest with at
//   most four workers, once in the default launch-seed world, followed by the art
//   tools' node:test suites (art/tools/**/*.test.ts, ship-check.ts and character-check.ts) with at
//   most four processes. ship-materials-check.ts stays on demand: it takes about 2 minutes building
//   the ship geometry.
// - test:art: Compare regenerated output bytes for all sets or the named sets and their dependants.
// - test:boot: the boot smoke suites, which the delivery gate runs through `make smoke`.
// - build: bundle.
// - bundle: the Vite build, naming the checked commit, which writes the Cloudflare Build Output
//   to .cloudflare/output/v1/.
// Writable `tests/container/run exec <command...>` skips these recipes: the launcher runs the
// command directly in the checkout mounted at /opt/check/work, with TMPDIR at /opt/check/scratch,
// so both resolve the image's locked /opt/check/node_modules.
const [category = "check", ...args] = process.argv.slice(2);
const evidence = "/tmp/evidence";
const checkStarted = performance.now();
const routineTest = category === "test" && args.length === 0;

// The checks run only inside the isolated check container. typecheck (TypeScript reads the
// sources and runs none) and bundle (the Vite build, which npm run build and preview use) run
// anywhere, a plain Node container included.
const ANYWHERE = new Set(["bundle", "typecheck"]);
const contained = !ANYWHERE.has(category);
if (
  contained &&
  (process.getuid?.() !== 19001 ||
    !existsSync("/.dockerenv") ||
    !["/work", "/work/source", "/tmp/work"].includes(process.cwd()))
) {
  // The host command that starts the container for each category Make or the launcher offers.
  const hostCommand = {
    build: "make build",
    check: "make check",
    lint: "make lint",
    "lint-only": "make lint",
    test: "make test",
    "test:art": "tests/container/run test:art",
    "test:boot": "make smoke",
    "test:game-kit": "tests/container/run test:game-kit",
  }[category];
  console.error(
    "Checks require UID 19001 inside the isolated container at /work, /work/source or /tmp/work." +
      (hostCommand ? ` On the host, run: ${hostCommand}` : ""),
  );
  process.exit(2);
}
// The build's commit for the kit's gameViteConfig: an explicit WORKERS_CI_COMMIT_SHA, else the
// checked revision. A source-only legacy copy still cannot qualify a full build identity.
if (!process.env.WORKERS_CI_COMMIT_SHA && process.env.CHECK_REVISION) {
  process.env.WORKERS_CI_COMMIT_SHA = process.env.CHECK_REVISION;
}
// The container masks .git, so the checked revision and its cleanliness attest the build's source
// to the kit's buildVersion (GAME_KIT_SOURCE_REVISION and GAME_KIT_SOURCE_CLEAN).
if (process.env.CHECK_REVISION && process.env.CHECK_SOURCE_DIRTY) {
  process.env.GAME_KIT_SOURCE_REVISION = process.env.CHECK_REVISION;
  process.env.GAME_KIT_SOURCE_CLEAN = String(process.env.CHECK_SOURCE_DIRTY === "false");
}

const node = (script, ...rest) => ["node", script, ...rest];
// Runs one command and exits on failure, for the steps a function recipe runs itself.
function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error || result.status !== 0) {
    const failure = `${command} ${args.join(" ")} failed: ${result.signal ?? result.status}`;
    console.error(result.error?.message ?? failure);
    process.exit(result.status || 1);
  }
}
// The pinned lint tools run through the package.json scripts that own their pins, so the
// container and a native run check one version from the lockfile.
function lintTools() {
  for (const script of ["lint:node", "lint:markdown"]) {
    run("npm", ["run", script]);
  }
}
const artInventoryCheck = node("art/build.ts", "--validate");
const artRebuildCheck = node("art/build.ts", "--check", ...args);
const unitTests = [
  node("node_modules/vitest/vitest.mjs", "run", "--maxWorkers=4", ...args),
  [
    "node",
    "--test",
    "--test-concurrency=4",
    "art/tools/**/*.test.ts",
    "art/tools/ship-check.ts",
    "art/tools/character-check.ts",
  ],
];
const RECIPES = {
  build: [["bundle"]],
  bundle: [node("node_modules/vite/bin/vite.js", "build")],
  check: (process.env.CHECK_TASKS || "lint test build")
    .split(/\s+/)
    .filter(Boolean)
    .map((task) => (task === "test" ? ["tests/container/check", task] : [task])),
  lint: [
    ["typecheck"],
    node("tools/hooks-smoke.mjs", "--output", `${evidence}/hooks.json`),
    ["lint-only"],
  ],
  "lint-only": [
    ["shellcheck", "--version"],
    ["shellcheck", "--", "tests/container/run", "tests/container/check", "tests/container/admit"],
    ["shellcheck", "--shell=sh", "--", ".husky/pre-commit"],
    lintTools,
  ],
  test: routineTest ? [artInventoryCheck, ...unitTests] : unitTests,
  "test:art": [artRebuildCheck],
  "test:boot": [
    node(
      "node_modules/vitest/vitest.mjs",
      "run",
      "--maxWorkers=4",
      "src/build/pages/bootProgress.test.ts",
      "src/entry/bootstrap.test.ts",
      "src/loading/startup.test.ts",
    ),
  ],
  "test:unit": unitTests,
  "test:game-kit": [
    node(
      "node_modules/vitest/vitest.mjs",
      "run",
      "--maxWorkers=4",
      "--configLoader",
      "runner",
      "--no-cache",
      "--no-fsModuleCache",
      "src/input/state.test.ts",
      "src/loading/progress.test.ts",
      "src/pwa/updateOffer.test.ts",
      "src/build/phaserBuild.test.ts",
      "src/ui/layout/core/tokens.test.ts",
    ),
  ],
  typecheck: [
    node("node_modules/typescript/bin/tsc", "--noEmit"),
    node("node_modules/typescript/bin/tsc", "--noEmit", "--project", "tsconfig.node.json"),
  ],
};
if (
  !Object.hasOwn(RECIPES, category) ||
  (!["test", "test:art"].includes(category) && args.length)
) {
  console.error(
    `Usage: tests/container/check <${Object.keys(RECIPES).sort().join("|")}> [test arguments]`,
  );
  process.exit(2);
}

if (routineTest) console.error(JSON.stringify({ event: "routine-test-start" }));

if (contained) {
  mkdirSync(evidence, { recursive: true });
}
if (!existsSync("node_modules")) {
  if (!existsSync("/opt/check/node_modules")) {
    console.error("Dependencies are not installed: run `npm ci` first.");
    process.exit(2);
  }
  // Vite writes .vite and .vite-temp beside packages, so the dependency root stays writable.
  mkdirSync("node_modules");
  for (const entry of readdirSync("/opt/check/node_modules")) {
    if (entry !== ".vite" && entry !== ".vite-temp") {
      symlinkSync(`/opt/check/node_modules/${entry}`, `node_modules/${entry}`);
    }
  }
}
// The hook proof makes its own scratch repository; ESLint and Prettier read .git/info/exclude.
if (["check", "lint", "lint-only"].includes(category)) {
  if (!existsSync(".git")) {
    const initialized = spawnSync("git", ["init", "--quiet", "--initial-branch", "main"], {
      stdio: "inherit",
    });
    if (initialized.error || initialized.status !== 0) {
      console.error(initialized.error?.message ?? "Cannot initialize scratch Git checkout.");
      process.exit(initialized.status || 1);
    }
  }
  mkdirSync(".git/info", { recursive: true });
  appendFileSync(".git/info/exclude", "\n/node_modules\n");
}

// Runs a category's steps: another category by name, a command, or a function. Inside the
// container each category logs its environment as it starts and its caches as it ends.
function runCategory(name) {
  if (contained) {
    const nofile = readFileSync("/proc/self/limits", "utf8")
      .split("\n")
      .find((line) => line.startsWith("Max open files"))
      ?.trim();
    console.error(
      JSON.stringify({
        event: "check-category",
        category: name,
        uid: process.getuid(),
        workspaceUid: lstatSync(".").uid,
        workspaceGid: lstatSync(".").gid,
        cwd: process.cwd(),
        node: process.version,
        nofile,
        sourceArchiveSha256: process.env.CHECK_SOURCE_SHA256 ?? null,
        revision: process.env.CHECK_REVISION ?? null,
        dependencyRootDirectory: lstatSync("node_modules").isDirectory(),
      }),
    );
  }
  for (const step of RECIPES[name]) {
    if (typeof step === "function") {
      step();
      continue;
    }
    if (step.length === 1 && Object.hasOwn(RECIPES, step[0])) {
      runCategory(step[0]);
      continue;
    }
    const [command, ...rest] = step;
    const event =
      step === artRebuildCheck
        ? "art-rebuild-check"
        : step === artInventoryCheck
          ? "art-inventory-check"
          : unitTests.includes(step)
            ? "test-runner"
            : undefined;
    const started = event === undefined ? null : performance.now();
    const result = spawnSync(command, rest, { stdio: "inherit" });
    if (started !== null) {
      console.error(
        JSON.stringify({
          event,
          command: step,
          elapsedMs: Math.round(performance.now() - started),
          exitCode: result.status,
          signal: result.signal,
          spawnError: result.error?.code ?? null,
        }),
      );
    }
    if (result.error || result.status !== 0) {
      console.error(
        result.error?.message ?? `${step.join(" ")} failed: ${result.signal ?? result.status}`,
      );
      process.exit(result.status || 1);
    }
  }
  if (contained) {
    console.error(
      JSON.stringify({
        event: "check-category-complete",
        category: name,
        viteTemp: existsSync("node_modules/.vite-temp"),
        viteCache: existsSync("node_modules/.vite"),
        hookProof:
          name === "lint" ? JSON.parse(readFileSync(`${evidence}/hooks.json`, "utf8")) : null,
      }),
    );
  }
}
runCategory(category);
if (routineTest) {
  console.error(
    JSON.stringify({
      event: "routine-test-complete",
      elapsedMs: Math.round(performance.now() - checkStarted),
    }),
  );
}
