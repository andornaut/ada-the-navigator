import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { afterEach } from "vitest";

import { createAdaActionRoot } from "./actionRoot.ts";

type Listening = Partial<Pick<EventTarget, "addEventListener" | "removeEventListener">>;
type FixtureView = Listening & Record<string, unknown>;
type FixtureDocument = Listening & { defaultView?: FixtureView | null; hidden?: boolean };

const releases: (() => void)[] = [];
const noop = () => {};

function listening<T extends Listening>(target: T): T {
  target.addEventListener ??= noop;
  target.removeEventListener ??= noop;
  return target;
}

/**
 * Fixture setup: Ada's action root on a unit test's minimal DOM, without pointer release or
 * required resources, released after each test. Fills the document and window members the Kit
 * root reads when the fixture DOM omits them; the root's own element class stands in for
 * HTMLElement and Node.
 */
export function fixtureAdaActions(root: HTMLElement): ActionRoot {
  const element = root as unknown as { contains?: (target: unknown) => boolean } & Record<
    string,
    unknown
  >;
  const owner = (element.ownerDocument ?? globalThis.document) as unknown as FixtureDocument;
  if (element.ownerDocument === undefined) {
    Object.defineProperty(element, "ownerDocument", { configurable: true, value: owner });
  }
  listening(owner);
  const kind = (element as object).constructor;
  const view = listening((owner.defaultView ??= {}) as FixtureView);
  if (!(typeof view.HTMLElement === "function" && element instanceof view.HTMLElement)) {
    view.HTMLElement = kind;
  }
  if (!(typeof view.Node === "function" && element instanceof view.Node)) {
    view.Node = kind;
  }
  // The Kit marks a native button's binding by class; a fixture element is one by its tag.
  view.HTMLButtonElement ??= class {
    static [Symbol.hasInstance](node: { tag?: string; tagName?: string } | null): boolean {
      return (node?.tagName ?? node?.tag)?.toLowerCase() === "button";
    }
  };
  view.performance ??= { now: () => Date.now() };
  view.setTimeout ??= (run: () => void, delay?: number) => setTimeout(run, delay);
  view.clearTimeout ??= (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
  // The Kit names an unbound control by its markup in assertBound's error.
  const prototype = Object.getPrototypeOf(element) as object;
  if (!("outerHTML" in element)) {
    Object.defineProperty(prototype, "outerHTML", {
      configurable: true,
      get(this: {
        attributes?: unknown;
        dataset?: Record<string, string>;
        tag?: string;
        tagName?: string;
      }) {
        const names = [
          ...(this.attributes instanceof Map ? [...this.attributes.keys()] : []),
          ...Object.keys(this.dataset ?? {}).map((key) => `data-${key}`),
        ];
        const tag = (this.tagName ?? this.tag ?? "element").toLowerCase();
        return `<${[tag, ...names].join(" ")}>`;
      },
    });
  }
  element.contains ??= (target: unknown) => {
    for (let node = target as { parentElement?: unknown } | null; node;) {
      if (node === root) {
        return true;
      }
      node = (node.parentElement ?? null) as typeof node;
    }
    return false;
  };
  const actions = createAdaActionRoot({}, root);
  releases.push(actions.dispose);
  return actions;
}

/** fixtureAdaActions for a fixture element, returning the element. */
export function fixtureActionRoot<T>(root: T): T {
  fixtureAdaActions(root as unknown as HTMLElement);
  return root;
}

afterEach(() => {
  for (const release of releases.splice(0).reverse()) {
    release();
  }
});
