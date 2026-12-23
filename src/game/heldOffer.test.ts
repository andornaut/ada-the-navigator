import { createRequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { followUpdateOffer } from "@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard";
import { expect, it, vi } from "vitest";

import { createUpdateOffer } from "../pwa/updateOffer.ts";
import { JumpSignal, loadingWithJumps } from "./heldOffer.ts";

function fixture() {
  const jumps = new JumpSignal();
  const loading = createRequiredLoading();
  const offer = createUpdateOffer();
  const pause = vi.fn(() => () => undefined);
  const follower = followUpdateOffer(
    {
      back: new EventTarget(),
      card: () => ({ accepts: () => true, close: vi.fn(), open: vi.fn(), setTitle: vi.fn() }),
      loading: loadingWithJumps(jumps, loading),
      pause,
      save: vi.fn(),
    },
    offer,
  );
  const stage = () => offer.offer({ accept: vi.fn(), dismiss: vi.fn() } as never);
  return { follower, jumps, loading, pause, stage };
}

it("holds an update staged during a jump, without pausing play, until the jump has ended", async () => {
  const { follower, jumps, pause, stage } = fixture();
  jumps.active = true;
  stage();
  await Promise.resolve();
  expect(follower.isOpen()).toBe(false);
  expect(pause).not.toHaveBeenCalled();

  jumps.active = false;
  // The jump's own cleanup, which unblocks input, runs before the card opens.
  expect(follower.isOpen()).toBe(false);
  await Promise.resolve();
  expect(follower.isOpen()).toBe(true);
  expect(pause).toHaveBeenCalledOnce();
});

it("opens an update at once outside a jump, and none after the card is gone", async () => {
  const shown = fixture();
  shown.stage();
  expect(shown.follower.isOpen()).toBe(true);

  const gone = fixture();
  gone.jumps.active = true;
  gone.stage();
  gone.jumps.active = false;
  gone.follower.dispose();
  await Promise.resolve();
  expect(gone.pause).not.toHaveBeenCalled();
});

it("still waits for required loading", async () => {
  const { follower, jumps, loading, stage } = fixture();
  let status: "loading" | "ready" = "loading";
  loading.observe({ retry: () => undefined, status: () => status });
  jumps.active = true;
  stage();
  jumps.active = false;
  await Promise.resolve();
  expect(follower.isOpen()).toBe(false);
  status = "ready";
  loading.invalidate();
  expect(follower.isOpen()).toBe(true);
});
