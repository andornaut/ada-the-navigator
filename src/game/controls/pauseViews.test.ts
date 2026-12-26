import { expect, it } from "vitest";

import type { createPauseCards, PauseState } from "../../ui/pause/index.ts";
import { pauseWhenShown } from "./pauseViews.ts";

type PauseCards = ReturnType<typeof createPauseCards>;

/** Cards that record each view they render and each Map their render reads, open or closed. */
function recordingCards() {
  let open = false;
  const rendered: string[] = [];
  const contexts: Parameters<PauseCards["openContextQuests"]>[] = [];
  const cards = {
    isOpen: () => open,
    open: () => {
      open = true;
      rendered.push("open");
    },
    openContextQuests: (...args: Parameters<PauseCards["openContextQuests"]>) => {
      contexts.push(args);
      open = true;
      rendered.push("context");
      return true;
    },
    openMap: () => {
      open = true;
      rendered.push("map");
    },
    openMenu: () => {
      open = true;
      rendered.push("menu");
    },
    openQuest: () => {
      open = true;
      rendered.push("quest");
    },
    openQuests: () => {
      open = true;
      rendered.push("quests");
    },
    restorePaused: () => {
      open = true;
      rendered.push("restore");
    },
    setState: (view: PauseState) => {
      rendered.push(`render ${String(view.map?.mapped)}`);
    },
  };
  return {
    cards: pauseWhenShown(cards as unknown as PauseCards),
    close: () => {
      open = false;
    },
    contexts,
    rendered,
  };
}

/** A frame's view whose Map counts its builds, as the scene builds it on first read. */
function frame(mapped: number, builds: { count: number }): PauseState {
  return {
    carrying: false,
    field: null,
    inDanger: false,
    job: null,
    get map() {
      builds.count++;
      return {
        explored: [],
        facing: { x: 0, y: -1 },
        mapped,
        places: [],
        player: { x: 0, y: 0 },
        quests: [],
        revealRadius: 2500,
        searchArea: null,
        surveyed: 0,
      };
    },
    place: "flight",
    ship: null,
    stardust: null,
    towing: false,
  };
}

it("builds no Map while the cards are closed, and renders only the latest view as they open", () => {
  const { cards, rendered } = recordingCards();
  const builds = { count: 0 };
  for (let mapped = 0; mapped < 600; mapped++) {
    cards.setState(frame(mapped, builds));
  }
  expect(builds.count).toBe(0);
  expect(rendered).toEqual([]);
  cards.open();
  expect(rendered).toEqual(["render 599", "open"]);
  expect(builds.count).toBe(1);
});

it("renders every frame's view while the cards are open", () => {
  const { cards, close, rendered } = recordingCards();
  const builds = { count: 0 };
  cards.open();
  cards.setState(frame(1, builds));
  cards.setState(frame(2, builds));
  expect(rendered).toEqual(["open", "render 1", "render 2"]);
  close();
  cards.setState(frame(3, builds));
  expect(rendered).toHaveLength(3);
  expect(builds.count).toBe(2);
});

it("renders the held view before each way the cards open from closed", () => {
  const ways: [string, (cards: PauseCards) => void][] = [
    ["context", (cards) => cards.openContextQuests({ quests: [], targetId: "station" } as never)],
    ["map", (cards) => cards.openMap()],
    ["menu", (cards) => cards.openMenu()],
    ["quest", (cards) => cards.openQuest("job:1", "flight")],
    ["quests", (cards) => cards.openQuests("quests")],
    ["restore", (cards) => cards.restorePaused("settings")],
  ];
  for (const [name, openBy] of ways) {
    const { cards, rendered } = recordingCards();
    cards.setState(frame(7, { count: 0 }));
    openBy(cards);
    expect(rendered).toEqual(["render 7", name]);
  }
});

it("passes the exact marker use port through the deferred context opening", () => {
  const { cards, contexts, rendered } = recordingCards();
  const context = { quests: [], targetId: "station" };
  const use = { label: () => "Dock", run: () => {} };
  cards.setState(frame(7, { count: 0 }));
  expect(cards.openContextQuests(context, use)).toBe(true);
  expect(rendered).toEqual(["render 7", "context"]);
  expect(contexts[0]?.[0]).toBe(context);
  expect(contexts[0]?.[1]).toBe(use);
});
