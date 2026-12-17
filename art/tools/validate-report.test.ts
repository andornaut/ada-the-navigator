import assert from "node:assert/strict";
import { test } from "node:test";

import { type ValidatePhase, validatePhases } from "./validate-report.ts";

// Art Kit's --validate output per phase: a pass, or the affected sets and the stale error.
const results: Record<
  string,
  { lines: [stream: "log" | "error", line: string][]; status: number }
> = {
  world: { lines: [["log", "Art validation passed (770 inputs, 111 outputs)"]], status: 0 },
  fleet: {
    lines: [
      ["log", "Affected art sets: fleet"],
      ["error", "Art validation is stale; use --regenerate"],
    ],
    status: 1,
  },
  ui: { lines: [["error", "Art declarations lack matching evidence"]], status: 1 },
  previews: {
    lines: [
      ["log", "Affected art sets: sunflower, cartwheel"],
      ["error", "Art validation is stale; use --regenerate"],
    ],
    status: 1,
  },
};

const validate: ValidatePhase = async (output, phase) => {
  for (const [stream, line] of results[phase]!.lines) output[stream](line);
  return results[phase]!.status;
};

function capture() {
  const lines: string[] = [];
  return {
    lines,
    output: {
      error: (line: string) => lines.push(`error: ${line}`),
      log: (line: string) => lines.push(`log: ${line}`),
    },
  };
}

test("validation reports every stale phase with its regenerate command", async () => {
  const { lines, output } = capture();
  const status = await validatePhases(output, validate, ["world", "fleet", "ui", "previews"]);
  assert.equal(status, 1);
  assert.deepEqual(lines, [
    "log: Art validation passed (770 inputs, 111 outputs)",
    "error: Stale: fleet (regenerate with: node art/build.ts --regenerate fleet)",
    "error: Art declarations lack matching evidence",
    "error: Stale: sunflower, cartwheel (regenerate with: node art/build.ts --regenerate previews)",
  ]);
});

test("passing validation output and status are unchanged", async () => {
  const { lines, output } = capture();
  assert.equal(await validatePhases(output, validate, ["world"]), 0);
  assert.deepEqual(lines, ["log: Art validation passed (770 inputs, 111 outputs)"]);
});
