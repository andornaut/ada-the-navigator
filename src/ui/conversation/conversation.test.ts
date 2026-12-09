import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  CAPITAL_CAPTAINS,
  type CapitalCaptain,
  isCapitalCaptain,
} from "../../data/capitalCaptains.ts";
import { castPortrait, SPEAKER_CAST } from "../../data/cast.ts";
import { SPEAKERS } from "../../data/conversations.ts";
import { EMERGENCY_RETURN } from "../../data/emergencyReturn.ts";
import {
  assertAdaActionBindings,
  assertAdaActionMetadata,
  resolveAdaHoldAction,
} from "../actions/actionBinding.ts";
import { bindAdaActionRoot } from "../actions/holdActionsAdapter.ts";
import { rootPressGuard } from "../actions/pressScope.ts";
import { units, VIEW_HOST_ID } from "../layout/core/css.ts";
import { boxOccupant, NOTICE_STYLE } from "../notice.ts";
import {
  COMPACT_PORTRAITS,
  CONVERSATION_STYLE,
  createConversationBox,
  portraitFrame,
  SPEAKING_FRAME_MS,
  TAB_COLOURS,
} from "./conversation.ts";

// The box's rules, by selector, from its stylesheet.
function rules(css: string): Map<string, string> {
  return new Map(
    Array.from(
      css.replace(/\/\*[\s\S]*?\*\//gu, "").matchAll(/([^{}]+)\{([^{}]*)\}/gu),
      ([, selector = "", body = ""]) => [selector.trim(), body.replace(/\s+/gu, "")],
    ),
  );
}

const squash = (value: string): string => value.replace(/\s+/gu, "");

describe("conversation box style", () => {
  const css = rules(CONVERSATION_STYLE);

  it("shows keyboard focus inside the dialogue face in normal and forced colors", () => {
    const selector = ".ada-conversation:focus-visible";
    const [normal, forced] = CONVERSATION_STYLE.split("@media (forced-colors:active){");
    expect(rules(normal ?? "").get(selector)).toBe(
      "outline:none;box-shadow:none;background:#ead4aa;color:#181425",
    );
    expect(rules(forced ?? "").get(selector)).toBe(
      "forced-color-adjust:none;background:Highlight;color:HighlightText",
    );
  });

  it("draws the conversation, game notice and save status on one ink panel at 0.65", () => {
    const panel = "background:rgb(242037/0.65)";
    expect(css.get(".ada-conversation")).toContain(panel);
    const notices = rules(NOTICE_STYLE);
    expect(notices.get("#game-status,\n#save-status")?.replace(/\s+/gu, "")).toContain(panel);
    expect(notices.get("#game-status")).not.toContain("background");
  });

  it("keeps only the emergency warning above the warp canvas", () => {
    const layer = (selector: string) => Number(/z-index:(\d+)/u.exec(css.get(selector) ?? "")?.[1]);
    expect(layer(".ada-conversation")).toBeLessThan(EMERGENCY_RETURN.layers.jump);
    expect(layer(".ada-conversation[data-emergency]")).toBeGreaterThan(
      EMERGENCY_RETURN.layers.jump,
    );
  });

  it("puts both portrait frames flush to the box and keeps each name above its text", () => {
    const box = ".ada-conversation";
    const left = `${box}[data-side="left"]:not([data-transmission])`;
    const right = `${box}[data-side="right"]:not([data-transmission])`;
    expect(css.get(left)).toBe("padding-left:0");
    expect(css.get(right)).toBe("padding-right:0");
    expect(css.get(`${box}[data-side="right"]`)).toBe("flex-direction:row-reverse");
    expect(css.get(`${left} .ada-conversation-name`)).toBe(`left:${squash(units(64))}`);
    expect(css.get(".ada-conversation-name")).toContain(`left:${squash(units(12))}`);
    expect(css.get(box)).toContain("text-align:left");
    expect(CONVERSATION_STYLE).not.toMatch(/text-align:\s*right|flex-end/u);
  });

  it("grows for wrapped speech and centers short lines within the portrait minimum", () => {
    const panel = css.get(".ada-conversation") ?? "";
    const text = css.get(".ada-conversation-text") ?? "";
    const line = css.get(".ada-conversation-line") ?? "";
    expect(panel).toContain("height:auto");
    expect(panel).toContain(`min-height:${squash(units(60))}`);
    expect(panel).toContain(`padding:${squash(`${units(4)} ${units(12)}`)}`);
    expect(panel).toContain(`gap:${squash(units(12))}`);
    expect(text).toContain("justify-content:center");
    expect(text).toContain(`padding-block:${squash(units(8))}`);
    expect(line).toContain("white-space:normal");
    expect(line).not.toMatch(/clamp|max-height|overflow:hidden/u);
  });

  it("uses the two native compact crops without sampling their separator row", () => {
    for (const speaker of ["blurbs", "dollop"]) {
      expect(css.get(`.ada-conversation-portrait[data-speaker="${speaker}"]`)).toBe(
        squash(
          `background:var(--ada-portrait-crop-image, none) 0 0 / ${units(44)} ${units(44)} no-repeat`,
        ),
      );
    }
  });

  it("gives every speaker a tab and keeps uncrewed radio transmissions portrait-free", () => {
    for (const speaker of Object.keys(SPEAKERS)) {
      expect(TAB_COLOURS).toHaveProperty(speaker);
      expect(css.get(`.ada-conversation[data-speaker="${speaker}"] .ada-conversation-name`)).toBe(
        `background:${TAB_COLOURS[speaker as keyof typeof TAB_COLOURS]}`,
      );
      if (isCapitalCaptain(speaker)) {
        expect(css.has(`.ada-conversation-portrait[data-speaker="${speaker}"]`)).toBe(false);
        expect(css.get(".ada-conversation[data-transmission] .ada-conversation-frame")).toBe(
          "display:none",
        );
        continue;
      }
      const cast = SPEAKER_CAST[speaker as keyof typeof SPEAKER_CAST];
      const sheet = cast
        ? castPortrait(cast, true)
        : COMPACT_PORTRAITS[speaker as keyof typeof COMPACT_PORTRAITS];
      const source =
        "crop" in sheet && sheet.crop
          ? "var(--ada-portrait-crop-image, none)"
          : `url('${sheet.url}')`;
      expect(css.get(`.ada-conversation-portrait[data-speaker="${speaker}"]`), speaker).toContain(
        squash(source),
      );
    }
    for (const sheet of Object.values(COMPACT_PORTRAITS)) {
      const asset = MANIFEST.assets.find(({ path }) => path === sheet.url);
      expect(asset, sheet.url).toBeDefined();
      expect(asset!.width / (asset!.frameWidth ?? 1)).toBe(sheet.frames);
    }
  });
});

const MANIFEST = JSON.parse(
  readFileSync(new URL("../../../public/art/manifest.json", import.meta.url), "utf8"),
) as {
  assets: {
    frameWidth?: number;
    frames?: Record<string, number>;
    id: string;
    path: string;
    width: number;
  }[];
};

// A compact sheet's named frames, from the manifest.
function frames(id: string): Record<string, number> {
  return MANIFEST.assets.find((asset) => asset.id === `${id}-portrait-compact`)?.frames ?? {};
}

describe("conversation portraits", () => {
  const line = { elapsed: 0, mood: "neutral", named: false } as const;

  it("loop Astra's speaking frames at 120 ms each for as long as her line shows", () => {
    const at = (elapsed: number) => portraitFrame(false, { ...line, elapsed, speaker: "astra" });
    expect(SPEAKING_FRAME_MS).toBe(120);
    expect([0, 0.12, 0.24, 0.36, 0.48, 4.99].map(at)).toEqual([1, 2, 3, 4, 1, 2]);
    expect(
      [0, 0.12, 0.36].map((elapsed) => portraitFrame(true, { ...line, elapsed, speaker: "astra" })),
    ).toEqual([1, 1, 1]);
  });

  it("names a capital transmission without borrowing Archie's portrait", () => {
    for (const speaker of Object.keys(CAPITAL_CAPTAINS) as CapitalCaptain[]) {
      expect(SPEAKERS[speaker]).toBe(CAPITAL_CAPTAINS[speaker]);
      expect(portraitFrame(false, { ...line, elapsed: 0.25, speaker })).toBe(-1);
    }
  });

  it("loop Archie's unknown frames, then his named ones once his tab reads his name", () => {
    const archie = { ...line, elapsed: 0.25, speaker: "archie" } as const;
    expect(portraitFrame(false, archie)).toBe(frames("archie")["unknown-speaking-3"]);
    expect(portraitFrame(false, { ...archie, named: true })).toBe(
      frames("archie")["named-speaking-3"],
    );
    expect(portraitFrame(true, { ...archie, named: true })).toBe(
      frames("archie")["named-speaking-1"],
    );
  });

  it("show Ada's and Penny's mood without a loop, neutral where the sheet has none", () => {
    for (const elapsed of [0, 0.12, 3]) {
      expect(portraitFrame(false, { ...line, elapsed, mood: "happy", speaker: "ada" })).toBe(0);
      expect(portraitFrame(false, { ...line, elapsed, speaker: "ada" })).toBe(1);
      expect(portraitFrame(false, { ...line, elapsed, mood: "happy", speaker: "penny" })).toBe(0);
      expect(portraitFrame(false, { ...line, elapsed, mood: "upset", speaker: "penny" })).toBe(2);
    }
    // Ada's sheet has no upset frame.
    expect(portraitFrame(false, { ...line, mood: "upset", speaker: "ada" })).toBe(1);
  });
});

describe("box slot", () => {
  it("shows a line, else the game notice, else the save status", () => {
    const shows = (line: boolean, notice: boolean, saveStatus: boolean) =>
      boxOccupant({ line, notice, saveStatus });
    expect(shows(true, true, true)).toBe("line");
    expect(shows(true, false, false)).toBe("line");
    expect(shows(false, true, true)).toBe("notice");
    expect(shows(false, false, true)).toBe("save");
    expect(shows(false, false, false)).toBeNull();
  });
});

class ConversationElement extends EventTarget {
  className = "";
  readonly classList = {
    add: (...names: string[]) => {
      this.className = [...new Set([...this.className.split(" "), ...names])]
        .filter(Boolean)
        .join(" ");
    },
    toggle: (name: string, force?: boolean) => {
      const classes = new Set(this.className.split(" ").filter(Boolean));
      const present = force ?? !classes.has(name);
      if (present) {
        classes.add(name);
      } else {
        classes.delete(name);
      }
      this.className = [...classes].join(" ");
      return present;
    },
  };
  disabled = false;
  hidden = false;
  type = "";
  private text = "";
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(text: string) {
    this.replaceChildren();
    this.text = text;
  }
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly children: ConversationElement[] = [];
  parentElement: ConversationElement | null = null;
  readonly tag: string;
  constructor(tag: string) {
    super();
    this.tag = tag;
  }
  get ownerDocument() {
    return document;
  }
  get isConnected(): boolean {
    return this === (document.body as unknown) || (this.parentElement?.isConnected ?? false);
  }
  append(...children: (ConversationElement | string)[]) {
    for (const value of children) {
      const child =
        typeof value === "string"
          ? Object.assign(new ConversationElement("#text"), { textContent: value })
          : value;
      child.remove();
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...children: (ConversationElement | string)[]) {
    this.text = "";
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...children);
  }
  remove() {
    const siblings = this.parentElement?.children;
    if (siblings) {
      siblings.splice(siblings.indexOf(this), 1);
    }
    this.parentElement = null;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const rule = part.trim();
      return (
        rule === this.tag ||
        (rule === ":disabled" && this.disabled) ||
        (rule === "[data-action]" && this.dataset.action !== undefined)
      );
    });
  }
  querySelectorAll(selector: string): ConversationElement[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  closest(selector: string): ConversationElement | null {
    if (
      (this.hidden && selector.includes("[hidden]")) ||
      (selector.includes("[inert]") && this.attributes.has("inert"))
    ) {
      return this;
    }
    return this.parentElement?.closest(selector) ?? null;
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, enabled: boolean) {
    if (enabled) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
}

const publicationLine = {
  elapsed: 0,
  key: "publication:0",
  mood: "neutral",
  name: "Penny",
  named: false,
  side: "left",
  speaker: "penny",
  text: "A line",
} as const;
const asHTMLElement = (node: ConversationElement) => node as unknown as HTMLElement;

function conversationDocument(host?: ConversationElement) {
  const body = new ConversationElement("body");
  if (host) {
    body.append(host);
  }
  const created: ConversationElement[] = [];
  const doc = Object.assign(new EventTarget(), {
    body,
    createElement(tag: string) {
      const node = new ConversationElement(tag);
      created.push(node);
      return node;
    },
    createTextNode(text: string) {
      return Object.assign(new ConversationElement("#text"), { textContent: text });
    },
    defaultView: Object.assign(new EventTarget(), {
      HTMLElement: ConversationElement,
      Node: ConversationElement,
      clearTimeout,
      getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      performance,
      setTimeout,
    }),
    getElementById: vi.fn((id: string) => (id === VIEW_HOST_ID ? (host ?? null) : null)),
    hidden: false,
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  return { created, doc };
}

describe("conversation dismiss publication", () => {
  it("publishes the original dismiss action bound and owns one touch release", () => {
    const host = new ConversationElement("div");
    const root = asHTMLElement(host);
    const { doc } = conversationDocument(host);
    const append = host.append.bind(host);
    const publish = vi.spyOn(host, "append").mockImplementation((button) => {
      assert(button instanceof ConversationElement);
      append(button);
      expect(button.hidden).toBe(true);
      expect(button.dataset.action).toBe("conversation");
      expect(button.getAttribute("aria-live")).toBe("polite");
      expect(button.getAttribute("aria-label")).toBeNull();
      expect(button.children.map(({ className }) => className)).toEqual([
        "ada-conversation-frame",
        "ada-conversation-text",
        "ada-conversation-name",
      ]);
      assertAdaActionMetadata(asHTMLElement(button));
      assertAdaActionBindings(asHTMLElement(button));
    });
    const attached = bindAdaActionRoot(
      {
        guard: rootPressGuard(root),
        pointerRelease: { resolvePointer: () => asHTMLElement(host.children[0]!) },
        requiredReady: () => true,
        subscribeRequired: () => () => {},
      },
      root,
    );
    const dismissed = vi.fn();
    try {
      const box = createConversationBox(dismissed);
      try {
        const button = host.children[0]!;
        expect(doc.getElementById).toHaveBeenCalledExactlyOnceWith(VIEW_HOST_ID);
        expect(publish).toHaveBeenCalledExactlyOnceWith(button);
        const initial = resolveAdaHoldAction(root, button)!;
        expect(initial.available()).toBe(false);
        box.render(publicationLine, true, true);
        expect(host.children).toEqual([button]);
        const visible = resolveAdaHoldAction(root, button)!;
        expect(visible.identity).not.toBe(initial.identity);
        box.render({ ...publicationLine, elapsed: 1 }, true, true);
        expect(resolveAdaHoldAction(root, button)?.identity).toBe(visible.identity);
        initial.activate();
        expect(dismissed).not.toHaveBeenCalled();
        const pointer = (type: string) =>
          Object.defineProperty(
            Object.assign(new Event(type, { cancelable: true }), {
              button: 0,
              clientX: 0,
              clientY: 0,
              detail: 1,
              isPrimary: true,
              pointerId: 7,
              pointerType: "touch",
            }),
            "target",
            { value: button },
          );
        const press = pointer("pointerdown");
        doc.dispatchEvent(press);
        host.dispatchEvent(press);
        doc.dispatchEvent(pointer("pointerup"));
        expect(dismissed).toHaveBeenCalledOnce();
        const compatibility = pointer("click");
        host.dispatchEvent(compatibility);
        if (!compatibility.defaultPrevented) {
          button.dispatchEvent(compatibility);
        }
        expect(dismissed).toHaveBeenCalledOnce();

        const pending = pointer("pointerdown");
        doc.dispatchEvent(pending);
        host.dispatchEvent(pending);
        box.render({ ...publicationLine, key: "publication:1", text: "The next line" }, true, true);
        doc.dispatchEvent(pointer("pointerup"));
        const staleClick = pointer("click");
        host.dispatchEvent(staleClick);
        if (!staleClick.defaultPrevented) {
          button.dispatchEvent(staleClick);
        }
        expect(visible.available()).toBe(false);
        visible.activate();
        expect(dismissed).toHaveBeenCalledOnce();

        const nativeClick = new Event("click");
        const stop = vi.spyOn(nativeClick, "stopPropagation");
        button.dispatchEvent(nativeClick);
        expect(stop).toHaveBeenCalledOnce();
        expect(dismissed).toHaveBeenCalledTimes(2);
        box.render(null, true, true);
        button.dispatchEvent(new Event("click"));
        expect(button.hidden).toBe(true);
        expect(button.children[1]?.children[0]?.textContent).toBe("The next line");
        expect(dismissed).toHaveBeenCalledTimes(2);
      } finally {
        box.dispose();
      }
      const button = publish.mock.calls[0]?.[0];
      assert(button instanceof ConversationElement);
      expect(button.parentElement).toBeNull();
      expect(() => assertAdaActionMetadata(asHTMLElement(button))).toThrow(
        "no registered action binding",
      );
    } finally {
      publish.mockRestore();
      attached.dispose();
      vi.unstubAllGlobals();
    }
  });

  it("releases the first binding if host publication throws", () => {
    const host = new ConversationElement("div");
    conversationDocument(host);
    const append = host.append.bind(host);
    const publish = vi.spyOn(host, "append").mockImplementation((button) => {
      assert(button instanceof ConversationElement);
      append(button);
      assertAdaActionMetadata(asHTMLElement(button));
      throw new Error("publication interrupted");
    });
    try {
      expect(() => createConversationBox(vi.fn())).toThrow("publication interrupted");
      expect(host.children).toEqual([]);
      const button = publish.mock.calls[0]?.[0];
      assert(button instanceof ConversationElement);
      expect(() => assertAdaActionMetadata(asHTMLElement(button))).toThrow(
        "no registered action binding",
      );
    } finally {
      publish.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("uses the task category and clears it when regular dialogue replaces a task line", () => {
    const { created } = conversationDocument();
    const box = createConversationBox(vi.fn());
    try {
      const button = created.find((element) => element.tag === "button")!;
      for (const category of ["story", "job", "project"] as const) {
        box.render({ ...publicationLine, key: category, quest: { category } }, true, true);
        expect(button.dataset.quest).toBe(category);
      }
      box.render(publicationLine, true, true);
      expect(button.dataset.quest).toBeUndefined();
    } finally {
      box.dispose();
      vi.unstubAllGlobals();
    }
  });

  it("expands controls outside marked words and ignores offsets on different desktop copy", () => {
    const { created } = conversationDocument();
    const box = createConversationBox(vi.fn());
    try {
      const button = created.find((element) => element.tag === "button")!;
      const words = button.children[1]!.children[0]!;
      const text = "Press {use} to claim +20 Stardust.";
      const line = {
        ...publicationLine,
        desktop: "Press E to claim a reward.",
        inlineText: {
          icons: [{ end: 24, icon: "stardust", start: 21 }],
          text,
        },
        text,
      } as const;
      box.render(line, false, true);
      const control = words.children.find(({ className }) => className === "ada-control-help");
      const amount = words.children.find(({ className }) => className === "ada-dialogue-inline");
      expect(control?.children[1]?.dataset.control).toBe("use");
      expect(amount?.textContent).toBe("+20");
      expect(amount?.children.find(({ tag }) => tag === "img")?.getAttribute("aria-hidden")).toBe(
        "true",
      );
      expect(words.textContent).toBe("Press Use to claim +20 Stardust.");
      box.render({ ...line, elapsed: 1 }, false, true);
      expect(words.children).toContain(amount);
      box.render(line, true, true);
      expect(words.textContent).toBe(line.desktop);
      expect(words.children).toEqual([]);
    } finally {
      box.dispose();
      vi.unstubAllGlobals();
    }
  });

  it("keeps a no-host conversation detached and unavailable", () => {
    const { created, doc } = conversationDocument();
    const dismissed = vi.fn();
    const box = createConversationBox(dismissed);
    try {
      const button = created.find((element) => element.tag === "button")!;
      expect(doc.getElementById).toHaveBeenCalledExactlyOnceWith(VIEW_HOST_ID);
      expect(doc.body.children).toEqual([]);
      expect(button.isConnected).toBe(false);
      assertAdaActionMetadata(asHTMLElement(button));
      box.render(publicationLine, true, true);
      button.dispatchEvent(new Event("click"));
      expect(dismissed).not.toHaveBeenCalled();
      expect(button.parentElement).toBeNull();
    } finally {
      box.dispose();
      vi.unstubAllGlobals();
    }
  });
});
