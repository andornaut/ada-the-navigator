import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import { describe, expect, it } from "vitest";

import { SPEAKING_FRAME_MS } from "../dialoguePortraits.ts";
import { fromHudEdge, units } from "../layout/core/css.ts";
import { STORY_SKIP } from "../layout/core/playView.ts";
import {
  preloadStoryImages,
  STORYBOOK_STYLE,
  storyPageView,
  storyPortrait,
  storyPortraitFrame,
} from "./storybook.ts";

// One CSS rule's body from the storybook style.
function rule(selector: string): string {
  const start = STORYBOOK_STYLE.indexOf(`${selector}{`);
  expect(start).toBeGreaterThanOrEqual(0);
  return STORYBOOK_STYLE.slice(start, STORYBOOK_STYLE.indexOf("}", start));
}

describe("storybook page", () => {
  it("maps all four Storybook safe insets into the turned frame", () => {
    const sides = ["top", "right", "bottom", "left"];
    for (const [turn, physicalSides] of [
      ["", sides],
      [':root[data-frame-turn="90"] ', ["right", "bottom", "left", "top"]],
      [':root[data-frame-turn="-90"] ', ["left", "top", "right", "bottom"]],
    ] as const) {
      const spread = rule(`${turn}.ada-controls .ada-story-half`);
      sides.forEach((side, index) => {
        expect(spread).toContain(
          `--ada-story-inset-${side}:env(safe-area-inset-${physicalSides[index]},0px)`,
        );
      });
    }
  });

  it("scrolls only the text column, with the choices and page controls fixed", () => {
    const copy = rule(".ada-controls .ada-story-copy");
    expect(copy).toContain("overflow-y:auto");
    expect(copy).toContain("min-height:0");
    expect(rule(".ada-controls .ada-story-copy.ada-story-scrolls")).toContain(
      `padding-right:${units(14)}`,
    );
    expect(rule(".ada-controls .ada-story-choice-column")).not.toContain("overflow");
    expect(rule(".ada-controls .ada-story-controls")).toContain("margin-top:auto");
  });

  it("hides Next while optional questions are offered without treating them as material decisions", () => {
    const page = {
      background: "aboard" as const,
      id: "questions",
      next: "done",
      questions: [{ label: "Ask", next: "answer" }],
      text: "",
    };
    expect(storyPageView(page, page.questions, false, true)).toMatchObject({
      canSkip: false,
      next: false,
    });
    expect(storyPageView(page, [], true, true)).toMatchObject({ canSkip: false, next: true });
    const decision = {
      background: "aboard" as const,
      choices: [
        { label: "First", next: "one" },
        { label: "Second", next: "two" },
      ],
      id: "choice",
      text: "",
    };
    expect(storyPageView(decision, decision.choices, false, true)).toMatchObject({
      canSkip: false,
      next: false,
    });
  });

  it("scrolls the choices of a page past the limits, with the page controls fixed", () => {
    expect(rule(".ada-controls .ada-story-choice-column")).toContain("min-height:0");
    // Only an overflowing page's choices scroll; others keep their press areas unclipped.
    expect(rule(".ada-controls .ada-story-choices")).not.toContain("overflow");
    const choices = rule(".ada-controls .ada-story-choices.ada-story-scrolls");
    expect(choices).toContain("overflow-y:auto");
    expect(choices).toContain("min-height:0");
    expect(choices).toContain("flex:0 1 auto");
    expect(choices).toContain(`padding-right:${units(14)}`);
    // The choices keep their faces; the page controls never shrink or scroll.
    expect(rule(".ada-controls .ada-story-choices > .ada-button")).toContain("flex:none");
    expect(STORYBOOK_STYLE).not.toContain("grid-template-areas");
    const controls = rule(".ada-controls .ada-story-controls");
    expect(controls).toContain("flex:none");
    expect(controls).not.toContain("overflow");
  });
});

describe("the overnight recharge's overlays", () => {
  it("draws each overlay over the canvas at its box, nearest neighbour, taking no presses", () => {
    const overlay = rule(".ada-controls .ada-story-overlay");
    expect(overlay).toContain("position:absolute");
    expect(overlay).toContain("background:0 0 / 100% 100% no-repeat");
    expect(overlay).toContain("image-rendering:pixelated");
    expect(overlay).toContain("pointer-events:none");
  });
});

const MANIFEST = JSON.parse(
  readFileSync(new URL("../../../public/art/manifest.json", import.meta.url), "utf8"),
) as {
  assets: {
    frameWidth?: number;
    frames?: Record<string, number>;
    id: string;
    loops?: Record<string, { frame: number; ms: number; name: string }[]>;
    path: string;
    width: number;
  }[];
};
const asset = (id: string) => MANIFEST.assets.find((entry) => entry.id === id);

describe("story page portraits", () => {
  const astra = storyPortrait("Astra")!;

  it("scales the extracted full Phantom crops in the existing square slot", () => {
    for (const [name, key] of [
      ["Blurbs", "blurb-settler"],
      ["Dollop", "dollop"],
    ] as const) {
      const portrait = storyPortrait(name)!;
      expect(portrait.speaker).toBe(key);
      expect(storyPortraitFrame(false, portrait, 1)).toBe(0);
      expect(rule(`.ada-controls .ada-story-portrait[data-speaker="${key}"]`)).toContain(
        `background:var(--ada-portrait-crop-image, none) 0 0 / ${units(64)} ${units(64)} no-repeat`,
      );
    }
  });

  it("show no portrait for narration or a speaker Art has not drawn", () => {
    expect(storyPortrait(undefined)).toBeNull();
    expect(storyPortrait("Mom")?.speaker).toBe("mom");
    expect(storyPortrait("Dad")?.speaker).toBe("dad");
    expect(storyPortrait("Workshop")).toBeNull();
  });

  it("loop Astra's speaking frames at 120 ms while her page shows, held on speaking-1", () => {
    const { frames, loops } = asset("astra-portrait")!;
    expect(loops!.speaking!.map(({ ms }) => ms)).toEqual([120, 120, 120, 120]);
    expect(SPEAKING_FRAME_MS).toBe(120);
    const speaking = loops!.speaking!.map(({ frame }) => frame);
    expect([0, 0.12, 0.24, 0.36, 0.48].map((at) => storyPortraitFrame(false, astra, at))).toEqual([
      ...speaking,
      speaking[0],
    ]);
    for (const at of [0, 0.12, 0.36, 3]) {
      expect(storyPortraitFrame(true, astra, at)).toBe(frames!["speaking-1"]);
    }
  });
});

it("aligns the half spread's Next with the right edge of Skip in both HUD states", () => {
  const panel = rule(".ada-controls .ada-story.ada-story-half .ada-story-panel");
  expect(panel).toContain("padding-right:calc(var(--ada-story-action-right)");
  expect(rule(".ada-controls .ada-story-half > .ada-story-skip")).toContain(
    "right:var(--ada-story-action-right)",
  );
  expect(rule(".ada-controls .ada-story-half")).toContain(
    `--ada-story-action-right:max(${fromHudEdge("right", STORY_SKIP.right.besideSettings)},`,
  );
  expect(rule(".ada-controls.ada-no-settings-button .ada-story-half")).toContain(
    `--ada-story-action-right:max(${fromHudEdge("right", STORY_SKIP.right.corner)},`,
  );
});

it.each([true, false])(
  "preserves refit focus for Previous without stealing unrelated focus: %s",
  (focusPrevious) => {
    class FocusNode {
      hidden = false;
      dataset = {};
      closest() {
        return null;
      }
    }
    const previous = new FocusNode();
    const outside = new FocusNode();
    const body = new FocusNode();
    const document = { activeElement: focusPrevious ? previous : outside };
    const restored: FocusNode[] = [];
    const bindings = {
      HTMLElement: FocusNode,
      auditNavigation() {},
      backdropShown: null,
      base: {},
      disposed: false,
      document,
      fill: () => [],
      focusTarget: (node: FocusNode) => {
        restored.push(node);
        document.activeElement = node;
      },
      measureRun: () => {
        if (document.activeElement === previous) {
          document.activeElement = body;
        }
      },
      measuredRun: "run",
      navigationButtons: [],
      next: new FocusNode(),
      panel: { hidden: false },
      place() {},
      placePanelContent() {},
      previous,
      rendered: { background: "grandmaGarden", sleep: false },
    };
    const source = readFileSync(new URL("./storybook.ts", import.meta.url), "utf8");
    const start = source.indexOf("  const relayout = () => {");
    const end = source.indexOf("  window.addEventListener(VIEW_SCALE_EVENT, relayout)", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const relayout = compileFunction(
      `${source.slice(start, end)} return relayout;`,
      Object.keys(bindings),
    )(...Object.values(bindings)) as () => void;
    relayout();
    expect(restored).toEqual(focusPrevious ? [previous] : []);
    expect(document.activeElement).toBe(focusPrevious ? previous : outside);
  },
);

describe("holodisk frame preload", () => {
  // An Image stand-in whose decode settles when the test says.
  function fakeImages() {
    const made: { decode: () => Promise<void>; settle: (ok: boolean) => void; src: string }[] = [];
    const create = () => {
      let settle!: (ok: boolean) => void;
      const decoded = new Promise<void>((resolve, reject) => {
        settle = (ok) => (ok ? resolve() : reject(new Error("decode failed")));
      });
      const image = { decode: () => decoded, settle, src: "" };
      made.push(image);
      return image as unknown as HTMLImageElement;
    };
    return { create, made };
  }
  const frames = ["/art/aboard-holodisk-0.svg", "/art/aboard-holodisk-1.svg"];

  it("is ready only once every listed frame has decoded, a failed decode included", async () => {
    const { create, made } = fakeImages();
    const preload = preloadStoryImages(frames, create);
    let ready = false;
    void preload.ready(frames).then(() => {
      ready = true;
    });
    made[0]!.settle(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(ready).toBe(false);
    made[1]!.settle(false);
    await preload.ready(frames);
    expect(ready).toBe(true);
  });
});
