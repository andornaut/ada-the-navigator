import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8");

// A direct tests/container/run passes no NODE_VERSION, so the Dockerfile's default selects the
// version there and its own build check compares the default with itself.
it("builds the check image on the .nvmrc Node.js version by default", () => {
  const fallback = /^ARG NODE_VERSION=(\S+)$/mu.exec(read("tests/container/Dockerfile"))?.[1];
  expect(`v${fallback}`).toBe(read(".nvmrc").trim());
});
