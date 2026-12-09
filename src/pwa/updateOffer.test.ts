import { describe, expect, it, vi } from "vitest";

import { createUpdateOffer } from "./updateOffer.ts";

function fixture() {
  const save = vi.fn();
  const offer = createUpdateOffer();
  const visible: boolean[] = [];
  offer.subscribe((snapshot) => {
    if (snapshot.visible !== visible.at(-1)) {
      visible.push(snapshot.visible);
    }
  });
  const staged = (version = "next") => ({
    dismiss: vi.fn(),
    updateNow: vi.fn(async (before: () => void | PromiseLike<void>) => {
      await before();
    }),
    version,
  });
  return { offer, save, staged, visible };
}

describe("in-session update offer", () => {
  it("saves before Update now switches, once per showing, and closes after the switch", async () => {
    const f = fixture();
    const update = f.staged();
    f.offer.offer(update);
    f.offer.accept(f.save);
    f.offer.accept(f.save);
    f.offer.dismiss();
    expect(update.updateNow).toHaveBeenCalledOnce();
    expect(f.save).toHaveBeenCalledOnce();
    expect(update.dismiss).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(f.visible).toEqual([false, true, false]));
    expect(f.offer.current().accepting).toBe(false);
  });

  it("closes on a failed switch with the warning, so play continues", async () => {
    const f = fixture();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = new Error("save unavailable");
    const update = { ...f.staged(), updateNow: vi.fn(() => Promise.reject(error)) };
    f.offer.offer(update);
    f.offer.accept(f.save);
    await vi.waitFor(() => expect(f.visible).toEqual([false, true, false]));
    expect(warn).toHaveBeenCalledExactlyOnceWith("Update now could not switch builds.", error);
    expect(update.dismiss).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("replaces the shown offer with a newer one while Update now switches", async () => {
    const f = fixture();
    const old = f.staged("old");
    const newer = f.staged("newer");
    let finish!: () => void;
    old.updateNow.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    f.offer.offer(old);
    f.offer.accept(f.save);
    f.offer.offer(newer);
    expect(f.offer.current()).toMatchObject({ accepting: true, version: "newer" });
    f.offer.accept(f.save);
    expect(newer.updateNow).not.toHaveBeenCalled();
    finish();
    await vi.waitFor(() => expect(f.offer.current().accepting).toBe(false));
    expect(f.visible).toEqual([false, true]);
    f.offer.accept(f.save);
    expect(newer.updateNow).toHaveBeenCalledOnce();
  });
});
