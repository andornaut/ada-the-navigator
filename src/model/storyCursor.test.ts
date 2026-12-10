import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import {
  advance,
  boardingScene,
  currentPage,
  goBack,
  jumpHomeScene,
  openingScene,
  prologueScene,
  roomScene,
  type Scene,
  shownChoices,
  type StoryPosition,
  storyStart,
} from "./storybook.ts";
import { readStoryCursor, storyCursor, type StorySceneReference } from "./storyCursor.ts";

const labels = { next: CONTENT.labels.next!, pickUpRock: CONTENT.labels.pickUpRock! };
const key = (ref: StorySceneReference) =>
  JSON.stringify([ref.id, ref.variant ?? null, ref.background ?? null]);
function fixture() {
  const references = new Map<Scene, StorySceneReference>();
  const scenes = new Map<string, Scene>();
  const add = (scene: Scene, ref: StorySceneReference) => {
    references.set(scene, ref);
    scenes.set(key(ref), scene);
    return scene;
  };
  const opening = add(openingScene(CONTENT, 1), { id: "opening:1" });
  const first = add(openingScene(CONTENT, 1, true), { id: "opening:1", variant: "firstLaunch" });
  const prologue = add(prologueScene(CONTENT, labels), { id: "prologue" });
  const boarding = add(boardingScene(CONTENT, false), { id: "boarding" });
  const announce = add(boardingScene(CONTENT, true), { id: "boarding", variant: "announce" });
  const rooms = (["adaRoom", "adaRoomMorningCats", "adaRoomNight"] as const).map((background) =>
    add(roomScene(CONTENT, labels, false, background), { background, id: "room" }),
  );
  const jump = add(jumpHomeScene(CONTENT.labels.jumpHome!, CONTENT.labels.morningRecharge!), {
    id: "jumpHome",
  });
  const lost = add(
    jumpHomeScene(
      `${CONTENT.labels.jumpHome!}\n${CONTENT.labels.jumpHomeOreLost!}`,
      CONTENT.labels.morningRecharge!,
    ),
    { id: "jumpHome", variant: "oreLost" },
  );
  const reference = (scene: Scene) => references.get(scene)!;
  const resolve = vi.fn((ref: StorySceneReference) => scenes.get(key(ref)) ?? null);
  return { announce, boarding, first, jump, lost, opening, prologue, reference, resolve, rooms };
}
const encoded = (f: ReturnType<typeof fixture>, position: StoryPosition) =>
  JSON.parse(JSON.stringify(storyCursor(f, position)));

describe("canonical story cursors", () => {
  it("round-trips a real unresolved choice without selecting it or embedding its authored scene", () => {
    const f = fixture();
    let position = storyStart(f.first);
    while (position.page !== "opening") {
      position = advance(position)!;
    }
    const before = JSON.stringify(position);
    const cursor = encoded(f, position);
    const decoded = readStoryCursor(f, cursor)!;
    expect(decoded).not.toBeNull();
    expect(decoded.scene).toBe(f.first);
    expect(currentPage(decoded).choices).toEqual(
      CONTENT.chapters[1]!.openingChoices.map((label, index) => ({
        label,
        next: `opening:branch:${index}`,
      })),
    );
    expect(decoded.page).toBe("opening");
    expect(decoded.asked).toEqual([]);
    expect(decoded).toEqual(position);
    expect(JSON.stringify(position)).toBe(before);
    expect(Object.keys(cursor).sort()).toEqual(["current", "earlier", "version"]);
    expect(cursor.current.branches).toEqual([]);
    expect(Object.keys(cursor.current.scene).sort()).toEqual(["id", "variant"]);
    expect(JSON.stringify(cursor)).not.toContain(currentPage(position).text);
    expect(cursor.current.scene.effect).toBeUndefined();
  });

  it("saves the branch taken at a rejoin and rebuilds the parent chain from it", () => {
    const f = fixture();
    let position = storyStart(f.first);
    while (position.page !== "opening") {
      position = advance(position)!;
    }
    const rejoin = advance(advance(position, 1)!)!;
    expect(rejoin.page).toBe("opening:farewell");
    const cursor = encoded(f, rejoin);
    expect(cursor.current).toMatchObject({ branches: ["opening:branch:1"], page: rejoin.page });
    const decoded = readStoryCursor(f, cursor)!;
    expect(decoded).toEqual(rejoin);
    expect(goBack(decoded).page).toBe("opening:branch:1");
    cursor.current.branches = ["opening:branch:0"];
    expect(goBack(readStoryCursor(f, cursor)!).page).toBe("opening:branch:0");
    cursor.current.branches = [];
    expect(readStoryCursor(f, cursor)).toBeNull();
  });

  it("preserves explicit branch, optional-question history and Previous across scene boundaries", () => {
    const f = fixture();
    const choice = storyStart(f.opening);
    const branch = advance(choice, 1)!;
    let question = storyStart(f.prologue, [
      ...branch.trail,
      { asked: branch.asked, page: branch.page, scene: branch.scene },
    ]);
    while (!currentPage(question).questions?.length) {
      question = advance(question)!;
    }
    const answer = advance(question, 0)!;
    const returned = advance(answer)!;
    expect(returned.asked).toHaveLength(1);
    const cursor = encoded(f, returned);
    expect(cursor.earlier).toEqual([
      { asked: [], branches: [], page: "opening:branch:1", scene: { id: "opening:1" } },
    ]);
    const decoded = readStoryCursor(f, cursor)!;
    const chain = ({ asked, page, scene, trail }: StoryPosition) => [
      asked,
      page,
      scene,
      trail.map((step) => [step.page, step.scene]),
    ];
    expect(chain(decoded)).toEqual(chain(returned));
    expect(shownChoices(decoded)).toEqual(shownChoices(returned));
    // Previous from the returned question page goes to its parent, never the answer left.
    expect(goBack(decoded).page).toBe(goBack(question).page);
    expect(goBack(decoded).page).not.toBe(answer.page);
    expect(goBack(decoded).scene).toBe(f.prologue);
    expect(decoded.trail[0]!.scene).toBe(f.opening);
    expect(f.resolve.mock.calls.filter(([ref]) => ref.id === "prologue")).toHaveLength(1);
  });

  it("preserves every declared factory variant, including different references with the same scene id", () => {
    const f = fixture();
    const variants = [f.opening, f.first, f.boarding, f.announce, ...f.rooms, f.jump, f.lost];
    for (const scene of variants) {
      const position = storyStart(scene);
      const decoded = readStoryCursor(f, encoded(f, position))!;
      expect(decoded.scene).toBe(scene);
      expect(currentPage(decoded)).toEqual(currentPage(position));
    }
    const position = storyStart(f.announce, [
      { asked: [], page: f.boarding.pages[0]!.id, scene: f.boarding },
    ]);
    const decoded = readStoryCursor(f, encoded(f, position))!;
    expect(decoded.scene).toBe(f.announce);
    expect(decoded.trail[0]!.scene).toBe(f.boarding);
  });

  it.each([
    [
      "unknown scene",
      (value: ReturnType<typeof encoded>) => {
        value.current.scene.id = "missing";
      },
    ],
    [
      "unknown page",
      (value: ReturnType<typeof encoded>) => {
        value.current.page = "missing";
      },
    ],
    [
      "unknown asked target",
      (value: ReturnType<typeof encoded>) => {
        value.current.asked = ["missing"];
      },
    ],
    [
      "unknown variant",
      (value: ReturnType<typeof encoded>) => {
        value.current.scene.variant = "other";
      },
    ],
    [
      "embedded scene",
      (value: ReturnType<typeof encoded>) => {
        value.current.scene.pages = [];
      },
    ],
    [
      "root extra key",
      (value: ReturnType<typeof encoded>) => {
        value.effect = { kind: "prologue" };
      },
    ],
    [
      "unknown earlier page",
      (value: ReturnType<typeof encoded>) => {
        value.earlier = [{ ...value.current, page: "missing" }];
      },
    ],
    [
      "unused branch",
      (value: ReturnType<typeof encoded>) => {
        value.current.branches = ["opening:branch:0"];
      },
    ],
    [
      "version",
      (value: ReturnType<typeof encoded>) => {
        value.version = 2;
      },
    ],
  ] as const)("rejects %s without a partial restore", (_, mutate) => {
    const f = fixture();
    const value = encoded(f, storyStart(f.opening));
    mutate(value);
    expect(readStoryCursor(f, value)).toBeNull();
  });

  it("rejects duplicate asked targets", () => {
    const f = fixture();
    const question = f.prologue.pages.find((page) => page.questions?.length)!;
    const position = { ...storyStart(f.prologue), page: question.id };
    const value = encoded(f, position);
    const target = question.questions![0]!.next!;
    value.current.asked = [target, target];
    expect(readStoryCursor(f, value)).toBeNull();
  });

  it("rejects accessors, symbols and custom prototypes without reading accessors", () => {
    const f = fixture();
    const getter = vi.fn(() => "opening:1");
    const accessor = encoded(f, storyStart(f.opening));
    Object.defineProperty(accessor.current.scene, "id", { enumerable: true, get: getter });
    expect(readStoryCursor(f, accessor)).toBeNull();
    expect(getter).not.toHaveBeenCalled();
    const symbol = encoded(f, storyStart(f.opening));
    symbol[Symbol("hidden")] = true;
    expect(readStoryCursor(f, symbol)).toBeNull();
    const custom = encoded(f, storyStart(f.opening));
    Object.setPrototypeOf(custom.current, { extra: true });
    expect(readStoryCursor(f, custom)).toBeNull();
    const array = encoded(f, storyStart(f.opening));
    array.earlier.extra = true;
    expect(readStoryCursor(f, array)).toBeNull();
    const arrayAccessor = encoded(f, storyStart(f.opening));
    Object.defineProperty(arrayAccessor.current.asked, "0", { enumerable: true, get: getter });
    expect(readStoryCursor(f, arrayAccessor)).toBeNull();
    expect(getter).not.toHaveBeenCalled();
  });

  it("rejects resolver failures or mismatched canonical identities and copies serialized navigation arrays", () => {
    const f = fixture();
    const position = storyStart(f.opening);
    const cursor = storyCursor(f, position);
    expect(
      readStoryCursor(
        {
          resolve: () => {
            throw new Error("unsupported reference");
          },
        },
        cursor,
      ),
    ).toBeNull();
    expect(readStoryCursor({ resolve: () => f.prologue }, cursor)).toBeNull();
    expect(cursor.current.asked).not.toBe(position.asked);
    expect(cursor.earlier).not.toBe(position.trail);
    expect(() => storyCursor({ reference: () => ({ id: "missing" }) }, position)).toThrow(
      RangeError,
    );
  });
});
