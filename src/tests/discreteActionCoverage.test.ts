import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it, onTestFinished } from "vitest";

import {
  type DiscreteActionSource,
  scanDiscreteActionProject,
} from "../../tools/discrete-action-architecture.ts";
import {
  DISCRETE_ACTION_VERDICTS,
  type DiscreteActionReview,
  reviewDiscreteActionFindings,
} from "../../tools/discrete-action-review.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reviews = JSON.parse(
  readFileSync(join(root, "tools", "discrete-action-reviews.json"), "utf8"),
) as DiscreteActionReview[];

function review(sources: readonly DiscreteActionSource[], ledger: readonly DiscreteActionReview[]) {
  const { findings, unresolvedRuntimeAssertions } = scanDiscreteActionProject(sources);
  return {
    ...reviewDiscreteActionFindings(
      { reviews: ledger, sources },
      findings.filter(({ kind }) => !["non-action", "registered-action"].includes(kind)),
    ),
    unresolvedRuntimeAssertions,
  };
}

// The census runs in its own Node process: the test runner's module wrapping slows it several times.
it(
  "covers every listener the census cannot prove bound or inert with a current review",
  {
    timeout: 60_000,
  },
  () => {
    const directory = mkdtempSync(join(tmpdir(), "discrete-actions-"));
    onTestFinished(() => rmSync(directory, { force: true, recursive: true }));
    const report = join(directory, "report.json");
    // The checker exits 1 on an open finding, which the assertions below print.
    spawnSync(process.execPath, ["tools/check-discrete-actions.mjs", "--report", report], {
      cwd: root,
      stdio: ["ignore", "ignore", "inherit"],
    });
    const result = JSON.parse(readFileSync(report, "utf8")) as Pick<
      ReturnType<typeof review>,
      "stale" | "unpinned" | "unresolvedRuntimeAssertions" | "unreviewed"
    > & { readonly inputs: readonly unknown[]; readonly reviewed: number };
    expect(result.inputs.length).toBeGreaterThan(0);
    // An open finding prints its digest: review the listener, add a probe, then record it.
    expect(
      result.unreviewed.map(({ digest, kind, line, path, pinned, source }) => ({
        digest,
        kind,
        line,
        path,
        pinned,
        source,
      })),
    ).toEqual([]);
    expect(result.stale).toEqual([]);
    expect(result.unpinned).toEqual([]);
    expect(result.unresolvedRuntimeAssertions).toEqual([]);
    expect(result.reviewed).toBe(reviews.length);
  },
);

it("names a known verdict, a reason and an existing probe test for every review", () => {
  for (const entry of reviews) {
    expect(DISCRETE_ACTION_VERDICTS, entry.path).toContain(entry.verdict);
    expect(entry.reason.trim(), entry.path).not.toBe("");
    const probe = join(root, entry.probe.file);
    expect(existsSync(probe), entry.probe.file).toBe(true);
    expect(readFileSync(probe, "utf8"), entry.probe.title).toContain(
      JSON.stringify(entry.probe.title),
    );
  }
});

const cardSource = (named = "focus();", inline = "focus();") => ({
  path: "src/ui/card.ts",
  text: `
    export function mount(modal, close, options) {
      const press = (event) => { event.preventDefault(); ${named} };
      modal.addEventListener("pointerdown", press);
      modal.addEventListener("pointerup", (event) => { event.preventDefault(); ${inline} });
      modal.addEventListener("pointerdown", options.sound.unlock);
    }
  `,
});
const soundSource = (body: string) => ({
  path: "src/sound.ts",
  text: `export class Sound { unlock = () => { ${body} }; }`,
});
const SOUND_PIN = ["src/sound.ts#Sound.unlock"];

/** Records a review for each current finding, pinning the external callback's declaration. */
function recordReviews(sources: readonly DiscreteActionSource[]): DiscreteActionReview[] {
  const open = review(sources, [
    {
      digest: "",
      kind: "gesture-review",
      path: "src/ui/card.ts",
      pins: SOUND_PIN,
      probe: { file: "", title: "" },
      reason: "",
      verdict: "audio-unlock",
    },
  ]).unreviewed;
  expect(open).toHaveLength(3);
  return open.map(({ digest, external, kind, path, pinned }) => ({
    digest: external ? pinned![0]!.digest : digest,
    kind,
    path,
    ...(external ? { pins: SOUND_PIN } : {}),
    probe: { file: "", title: "" },
    reason: "probe",
    verdict: "focus",
  }));
}

it.each([
  ["the named callback's declaration", ["focus(); options.onReset();"], "context.resume();"],
  ["an inline callback", ["focus();", "focus(); options.onReset();"], "context.resume();"],
  ["a pinned callback in another module", [], "context.resume(); options.onReset();"],
] as const)("reopens a review when an action is injected into %s", (_case, card, sound) => {
  const sources = [cardSource(), soundSource("context.resume();")];
  const ledger = recordReviews(sources);
  const clean = review(sources, ledger);
  expect([clean.unreviewed, clean.stale, clean.unpinned]).toEqual([[], [], []]);
  const injected = review([cardSource(...card), soundSource(sound)], ledger);
  expect(injected.unreviewed).toHaveLength(1);
  expect(injected.stale).toHaveLength(1);
});

it("keeps a new listener open and refuses an external callback review that pins nothing", () => {
  const sources = [cardSource(), soundSource("context.resume();")];
  const ledger = recordReviews(sources);
  const added = review(
    [
      {
        ...sources[0]!,
        text: `${sources[0]!.text}\nmodal.addEventListener("pointerup", (event) => select(event));`,
      },
      sources[1]!,
    ],
    ledger,
  );
  expect(added.unreviewed.map(({ source }) => source)).toEqual([
    'modal.addEventListener("pointerup", (event) => select(event))',
  ]);
  const unpinnedLedger = review(sources, []).unreviewed.map(({ digest, kind, path }) => ({
    digest,
    kind,
    path,
    probe: { file: "", title: "" },
    reason: "probe",
    verdict: "focus" as const,
  }));
  const unpinned = review(sources, unpinnedLedger);
  expect(unpinned.unreviewed).toEqual([]);
  expect(unpinned.unpinned).toHaveLength(1);
});
