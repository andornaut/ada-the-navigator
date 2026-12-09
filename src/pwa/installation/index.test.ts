import type { LaunchFailureSnapshot } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import { beforeEach, expect, it, vi } from "vitest";

type Failure = typeof import("./index.ts").installationFailure;
let failure: Failure;

// The page holds one installation failure; each test takes a fresh page.
beforeEach(async () => {
  vi.resetModules();
  ({ installationFailure: failure } = await import("./index.ts"));
});

function record(target: Failure = failure) {
  const views: LaunchFailureSnapshot[] = [];
  const stop = target.subscribe((view) => views.push(view));
  return { stop, views };
}

it("replays the latest failure synchronously to a late presenter with the failed reason", () => {
  failure.reportFailure({ reason: "verification", retry: vi.fn() });
  const { views } = record();
  expect(views.map((view) => view.state)).toEqual([
    { attempt: 1, error: "verification", kind: "failed" },
  ]);
});

it("gives each report a fresh attempt and keeps it while loading", async () => {
  const { views } = record();
  failure.reportFailure({ reason: "network", retry: vi.fn() });
  await views.at(-1)!.retry();
  failure.reportFailure({ reason: "verification", retry: vi.fn() });
  expect(views.map((view) => view.state)).toEqual([
    { attempt: 1, error: "network", kind: "failed" },
    { attempt: 1, kind: "loading" },
    { attempt: 2, error: "verification", kind: "failed" },
  ]);
});

it("publishes loading before dispatching one captured Retry", async () => {
  const order: string[] = [];
  failure.subscribe((view) => order.push(view.state.kind));
  const retry = vi.fn(() => order.push("dispatch"));
  failure.reportFailure({ reason: "network", retry });
  const { retry: captured } = record().views[0]!;
  await Promise.all([captured(), captured()]);
  await captured();
  expect(order).toEqual(["failed", "loading", "dispatch"]);
  expect(retry).toHaveBeenCalledOnce();
});

it("makes a superseded failure's Retry inert", async () => {
  const first = vi.fn(),
    second = vi.fn();
  failure.reportFailure({ reason: "network", retry: first });
  const { views } = record();
  failure.reportFailure({ reason: "verification", retry: second });
  await views[0]!.retry();
  expect(first).not.toHaveBeenCalled();
  expect(views.at(-1)!.state).toEqual({ attempt: 2, error: "verification", kind: "failed" });
  await views.at(-1)!.retry();
  expect(second).toHaveBeenCalledOnce();
});

it("makes callbacks inert after disposal, including disposal while loading is notified", async () => {
  const retry = vi.fn();
  failure.subscribe((view) => {
    if (view.state.kind === "loading") {
      failure.dispose();
    }
  });
  const { views } = record();
  failure.reportFailure({ reason: "network", retry });
  await views[0]!.retry();
  expect(retry).not.toHaveBeenCalled();
  await views[0]!.retry();
  failure.reportFailure({ reason: "verification", retry });
  expect(record().views).toEqual([]);
  expect(retry).not.toHaveBeenCalled();
});

it("skips the dispatch when a presenter supersedes the failure while loading is notified", async () => {
  const first = vi.fn(),
    second = vi.fn();
  let superseded = false;
  failure.subscribe((view) => {
    if (view.state.kind === "loading" && !superseded) {
      superseded = true;
      failure.reportFailure({ reason: "verification", retry: second });
    }
  });
  const { views } = record();
  failure.reportFailure({ reason: "network", retry: first });
  await views[0]!.retry();
  expect(first).not.toHaveBeenCalled();
  expect(second).not.toHaveBeenCalled();
  expect(views.at(-1)!.state).toEqual({ attempt: 2, error: "verification", kind: "failed" });
});

it("keeps the failure and its Retry after a presenter unsubscribes", async () => {
  const retry = vi.fn();
  const unmounted = record();
  failure.reportFailure({ reason: "network", retry });
  unmounted.stop();
  failure.reportFailure({ reason: "verification", retry });
  expect(unmounted.views).toHaveLength(1);
  const { views } = record();
  expect(views[0]!.state).toEqual({ attempt: 2, error: "verification", kind: "failed" });
  await views[0]!.retry();
  expect(retry).toHaveBeenCalledOnce();
});
