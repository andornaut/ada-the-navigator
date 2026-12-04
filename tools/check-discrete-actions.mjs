import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

import { scanDiscreteActionProject } from "./discrete-action-architecture.ts";
import { reviewDiscreteActionFindings } from "./discrete-action-review.ts";

const root = process.cwd();
const sources = [];
const inputs = [];
function inspect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      inspect(file);
    } else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      const text = readFileSync(file, "utf8");
      const path = relative(root, file);
      inputs.push({ path, sha256: createHash("sha256").update(text).digest("hex") });
      sources.push({ path, text });
    }
  }
}
inspect(join(root, "src"));
const { factoryAssociations, findings, runtimeAssertions, unresolvedRuntimeAssertions } =
  scanDiscreteActionProject(sources);
const counts = Object.fromEntries(
  [
    "raw-discrete",
    "raw-standard-button",
    "gesture-review",
    "unresolved-event",
    "legacy-root",
    "unbound-discrete",
    "non-action",
    "registered-action",
  ].map((kind) => [kind, findings.filter((finding) => finding.kind === kind).length]),
);
// The reviewed listeners, relative to the scanned project: a project without the file has none.
const reviewsPath = join(root, "tools", "discrete-action-reviews.json");
const reviews = existsSync(reviewsPath) ? JSON.parse(readFileSync(reviewsPath, "utf8")) : [];
const { reviewed, stale, unpinned, unreviewed } = reviewDiscreteActionFindings(
  { reviews, sources },
  findings.filter((finding) => !["non-action", "registered-action"].includes(finding.kind)),
);
const blocking =
  unreviewed.length + stale.length + unpinned.length + unresolvedRuntimeAssertions.length;
const status = blocking ? "OPEN" : "CLOSED_LOCAL_STATIC_CHECKS";
const report = process.argv.indexOf("--report");
if (report >= 0) {
  writeFileSync(
    process.argv[report + 1],
    `${JSON.stringify(
      {
        status,
        counts,
        blocking,
        inputs,
        findings,
        reviewed: reviewed.length,
        unreviewed,
        stale,
        unpinned,
        factoryAssociations,
        runtimeAssertions,
        unresolvedRuntimeAssertions,
      },
      null,
      2,
    )}\n`,
  );
}
console.log(JSON.stringify({ status, counts, reviewed: reviewed.length, blocking }));
process.exitCode = blocking ? 1 : 0;
