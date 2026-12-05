import { offersInstall } from "@andornaut/game-kit/runtime/web/pwa/installState";
import { describe, expect, it, vi } from "vitest";

import type { InstallOutcome, InstallState, InstallStepsKind } from "../pwa/index.ts";
import { type InstallPort, startInstall, watchInstallRow } from "./installRow.ts";

function port(
  state: InstallState,
  outcome: InstallOutcome = "accepted",
  kind: InstallStepsKind = "other",
) {
  let listener: ((state: InstallState) => void) | undefined;
  const unsubscribe = vi.fn(() => {
    listener = undefined;
  });
  const fake: InstallPort = {
    install: vi.fn(() => Promise.resolve(outcome)),
    offers: offersInstall,
    onChange: (next) => {
      listener = next;
      return unsubscribe;
    },
    state: () => state,
    stepsKind: () => kind,
  };
  return { change: (next: InstallState) => listener?.(next), fake, unsubscribe };
}

describe("Settings Install row", () => {
  it("shows the Install row when browser steps are available", () => {
    const show = vi.fn();
    watchInstallRow(port("steps").fake, show);
    expect(show).toHaveBeenCalledWith(true);
  });

  it("follows install-state changes until it unsubscribes", () => {
    const { change, fake, unsubscribe } = port("prompt");
    const show = vi.fn();
    const stop = watchInstallRow(fake, show);
    change("installed");
    expect(show.mock.calls).toEqual([[true], [false]]);
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    change("prompt");
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("asks for the install prompt synchronously within the tap", () => {
    const { fake } = port("prompt");
    void startInstall(fake, vi.fn(), () => true);
    expect(fake.install).toHaveBeenCalledTimes(1);
  });

  it("opens iOS steps on a steps outcome", async () => {
    const kind = "ios";
    const openSteps = vi.fn();
    await startInstall(port("steps", "steps", kind).fake, openSteps, () => true);
    expect(openSteps).toHaveBeenCalledWith(kind);
  });

  it("opens no steps after a prompt or once Settings closed", async () => {
    const openSteps = vi.fn();
    await startInstall(port("prompt", "accepted", "ios").fake, openSteps, () => true);
    await startInstall(port("prompt", "dismissed", "ios").fake, openSteps, () => true);
    await startInstall(port("steps", "steps", "ios").fake, openSteps, () => false);
    expect(openSteps).not.toHaveBeenCalled();
  });
});
