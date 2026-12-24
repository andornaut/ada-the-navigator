import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** What replaces a module, a global or the clock, which later files in a worker would meet. */
const REPLACES = [
  /\bvi\.(?:doMock|hoisted|mock|resetModules|stubEnv|stubGlobal|useFakeTimers)\b/u,
  /\bglobalThis\.\w+ = /u,
  /\bObject\.(?:assign|defineProperty)\(globalThis\b/u,
];

/**
 * Vitest's projects: a file that replaces modules, globals or the clock runs isolated, and the
 * others share each worker's loaded modules, so a worker evaluates the model once.
 */
export function testProjects(repoRoot: string) {
  const files = globSync("src/**/*.test.ts", { cwd: repoRoot });
  const isolated = files.filter((file) => {
    const source = readFileSync(join(repoRoot, file), "utf8");
    return REPLACES.some((pattern) => pattern.test(source));
  });
  return [
    { extends: true as const, test: { include: isolated, isolate: true, name: "isolated" } },
    {
      extends: true as const,
      test: { exclude: isolated, include: ["src/**/*.test.ts"], isolate: false, name: "shared" },
    },
  ];
}
