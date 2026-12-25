import { expect, it } from "vitest";

import { HEAVY_SIGNATURES } from "../data/enemySignatures.ts";
import {
  advanceHammerTutorial,
  authoredLanceAction,
  hammerAllowsMount,
} from "./earlyEncounterPatterns.ts";

it("gives Hammer's first tell to the existing lance mount and releases the hold on loss or completion", () => {
  const lance = HEAVY_SIGNATURES.capital.lance.mount;
  const other = "weapon-right";
  expect(hammerAllowsMount({ lanceAvailable: true, phase: "ready" }, lance)).toBe(true);
  expect(hammerAllowsMount({ lanceAvailable: true, phase: "ready" }, other)).toBe(false);
  expect(hammerAllowsMount({ lanceAvailable: true, phase: "telling" }, lance)).toBe(false);
  expect(hammerAllowsMount({ lanceAvailable: true, phase: "telling" }, other)).toBe(false);
  expect(hammerAllowsMount({ lanceAvailable: false, phase: "telling" }, other)).toBe(true);
  expect(hammerAllowsMount({ lanceAvailable: true, phase: "complete" }, other)).toBe(true);
});

it("records Hammer's actual first tell, preserves its lock snapshot, and completes on each end event", () => {
  const ready = { phase: "ready" } as const;
  const tell = {
    age: 0,
    damage: 5,
    direction: { x: 1, y: 0 },
    muzzle: { x: 20, y: 30 },
    offset: { x: 2, y: 4 },
    volley: 3,
  };
  const started = advanceHammerTutorial(ready, { kind: "started", tell });
  expect(started).toEqual({ cue: true, state: { phase: "telling", tell } });
  const lock = { ...tell, age: 0.8, direction: { x: 0, y: 1 }, muzzle: { x: 21, y: 29 } };
  const updated = advanceHammerTutorial(started.state, { kind: "updated", tell: lock });
  expect(updated).toEqual({ cue: false, state: { phase: "telling", tell: lock } });
  expect(advanceHammerTutorial(updated.state, { kind: "started", tell })).toEqual(updated);
  for (const kind of ["cancelled", "fired", "unavailable"] as const) {
    const ended = advanceHammerTutorial(updated.state, { kind });
    expect(ended).toEqual({ cue: false, state: { phase: "complete" } });
    expect(advanceHammerTutorial(ended.state, { kind: "started", tell })).toEqual(ended);
  }
  expect(advanceHammerTutorial(ready, { kind: "unavailable" }).state.phase).toBe("complete");
});

it("tracks, locks and fires the ordinary lance, cancelling for owner or mount loss", () => {
  const owner = { disabled: false, hp: 2, mountHp: 1, salvaged: false };
  expect(authoredLanceAction({ age: 0.699, owner })).toBe("track");
  expect(authoredLanceAction({ age: 0.7, owner })).toBe("lock");
  expect(authoredLanceAction({ age: 0.999, owner })).toBe("lock");
  expect(authoredLanceAction({ age: 1, owner })).toBe("fire");
  for (const unavailable of [
    null,
    { ...owner, hp: 0 },
    { ...owner, disabled: true },
    { ...owner, salvaged: true },
    { ...owner, mountHp: null },
    { ...owner, mountHp: 0 },
  ]) {
    expect(authoredLanceAction({ age: 0.4, owner: unavailable })).toBe("cancel");
    expect(authoredLanceAction({ age: 0.8, owner: unavailable })).toBe("cancel");
    expect(authoredLanceAction({ age: 1, owner: unavailable })).toBe("cancel");
  }
});
