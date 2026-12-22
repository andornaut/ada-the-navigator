import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

const CHECKS_USAGE = "Usage: node tools/checks.mjs start";
const BROWSER_USAGE = "Usage: node tools/browser-check.mjs start";
// --weapons ends an accepted pacing command line after one short table, without a simulation.
const pacing = (...args: string[]) => ["tools/pacing-sim.ts", "--weapons", ...args];

it.each([
  ["a second start operand", ["tools/checks.mjs", "start", "all", "extra"], 1, CHECKS_USAGE],
  ["--ci before the mode", ["tools/checks.mjs", "start", "--ci", "all"], 1, CHECKS_USAGE],
  ["the retired test mode", ["tools/checks.mjs", "start", "test"], 1, "Unknown check mode"],
  ["collect without a name", ["tools/checks.mjs", "collect"], 1, CHECKS_USAGE],
  ["collect with two names", ["tools/checks.mjs", "collect", "a", "b"], 1, CHECKS_USAGE],
  ["start without evidence", ["tools/browser-check.mjs", "start"], 1, BROWSER_USAGE],
  [
    "--captures after the evidence directory",
    ["tools/browser-check.mjs", "start", ".check-results/gate", "--captures"],
    1,
    BROWSER_USAGE,
  ],
  ["browser collect without a name", ["tools/browser-check.mjs", "collect"], 1, BROWSER_USAGE],
  [
    "browser collect with two names",
    ["tools/browser-check.mjs", "collect", "a", "b"],
    1,
    BROWSER_USAGE,
  ],
  ["serve with an argument", ["tools/browser-check.mjs", "serve", "extra"], 1, BROWSER_USAGE],
  [
    "an unknown hook proof flag",
    ["tools/hooks-smoke.mjs", "--bogus"],
    2,
    "Usage: node tools/hooks-smoke.mjs",
  ],
  [
    "an unknown evidence mode",
    ["tools/ci-evidence.mjs", "begin", "nope"],
    2,
    "Usage: node tools/ci-evidence.mjs",
  ],
  [
    "a download size report without paths",
    ["tools/download-size.mjs"],
    2,
    "Usage: node tools/download-size.mjs",
  ],
  [
    "a UI string export without a path",
    ["tools/ui-strings.ts"],
    2,
    "Usage: node tools/ui-strings.ts",
  ],
  ["an unknown galaxy", pacing("--galaxy", "7"), 2, "--galaxy must be one of 1, 2, 3, 4, 5, 6: 7"],
  [
    "a seed count that is not a number",
    pacing("--seeds", "abc"),
    2,
    "--seeds must be a positive integer: abc",
  ],
  ["zero minutes", pacing("--minutes", "0"), 2, "--minutes must be a positive number: 0"],
  ["--set without a value", pacing("--set", "economy"), 2, "--set takes key=json: economy"],
  ["--set with malformed JSON", pacing("--set", "a={"), 2, "--set a takes a JSON value: {"],
  ["an unknown flag", pacing("--bogus"), 2, "Unknown or incomplete argument: --bogus"],
])("refuses %s before reaching Docker", (_name, args, status, cause) => {
  const scratch = mkdtempSync(join(tmpdir(), "ada-tool-arguments-"));
  const reached = join(scratch, "docker-reached");
  writeFileSync(join(scratch, "docker"), `#!/bin/sh\n: > "${reached}"\nexit 1\n`, { mode: 0o755 });
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, PATH: `${scratch}:${process.env.PATH}` },
    timeout: 30000,
  });
  expect(result.error).toBeUndefined();
  expect(result.stderr).toContain(cause);
  expect(result.stderr).not.toContain("\n    at ");
  expect(result.status, result.stderr).toBe(status);
  expect(result.stdout).toBe("");
  expect(existsSync(reached)).toBe(false);
});
