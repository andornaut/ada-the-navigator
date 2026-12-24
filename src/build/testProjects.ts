import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** What replaces a module, a global or the clock, which later files in a worker would meet. */
const REPLACES = [
  /\bvi\s*\.\s*(?:doMock|hoisted|mock|resetModules|stubEnv|stubGlobal|useFakeTimers)\b/u,
  /\bglobalThis\.\w+ = /u,
  /\bObject\.(?:assign|defineProperty)\(globalThis\b/u,
];

/** Files that need a further 200 MB for a moment, too much on top of what a shared worker holds. */
const LARGE = new Set([
  "src/model/explored.test.ts",
  "src/model/firstStoryPlace.test.ts",
  "src/model/phantomAftermath.test.ts",
  "src/model/storyLead.test.ts",
]);

/** Files that load art, scenes or screens, which get workers without the model tests' memory. */
const VIEWS = /^src\/(?:art|game|ui)\//u;

/**
 * Vitest's projects: a file that replaces modules, globals or the clock, or is large, runs isolated, and the
 * others share each worker's loaded modules, so a worker evaluates the model once. A shared file
 * that leaves a global changed all the same fails in src/testGlobals.ts. Functions that keep
 * results by part of their arguments need the game's own arguments in a shared file.
 */
export function testProjects(repoRoot: string) {
  const files = globSync("src/**/*.test.ts", { cwd: repoRoot });
  const isolated = files.filter((file) => {
    const source = readFileSync(join(repoRoot, file), "utf8");
    return LARGE.has(file) || REPLACES.some((pattern) => pattern.test(source));
  });
  const shared = files.filter((file) => !isolated.includes(file)).toSorted();
  const model = shared.filter((file) => !VIEWS.test(file));
  // Memory grows with every file a worker runs, so the model's tests change workers halfway.
  const half = Math.ceil(model.length / 2);
  return [
    { extends: true as const, test: { include: isolated, isolate: true, name: "isolated" } },
    sharing("model-1", model.slice(0, half)),
    sharing("model-2", model.slice(half)),
    sharing(
      "views",
      shared.filter((file) => VIEWS.test(file)),
    ),
  ];
}

function sharing(name: string, include: string[]) {
  return {
    extends: true as const,
    test: { include, isolate: false, name, setupFiles: ["src/testGlobals.ts"] },
  };
}
