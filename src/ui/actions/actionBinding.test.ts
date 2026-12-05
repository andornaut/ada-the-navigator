import type { ControlAvailability } from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { afterEach, expect, it, vi } from "vitest";

import {
  type AdaActionOptions,
  bindAdaAction,
  resolveAdaForegroundAction,
} from "./actionBinding.ts";
import { registerAdaActionRoot } from "./actionRegistry.ts";

// The published foreground dispatcher lets Enter or Space reach a control's own native click only
// when the resolved action declares `native`; every other admitted control gets the dispatcher's
// activation. Ada declares it for its registered buttons, whose guarded click the registry owns.

class Element extends EventTarget {
  parentElement: Element | null = null;
  hidden = false;
  inert = false;
  readonly ownerDocument: { defaultView: typeof view };
  constructor() {
    super();
    this.ownerDocument = { defaultView: view };
  }
  get isConnected(): boolean {
    return this.parentElement?.isConnected ?? true;
  }
  contains(target: unknown): boolean {
    return (
      target === this ||
      (target instanceof Element &&
        target.parentElement !== null &&
        this.contains(target.parentElement))
    );
  }
  closest(selector: string): Element | null {
    return (selector.includes("[hidden]") && this.hidden) ||
      (selector.includes("[inert]") && this.inert)
      ? this
      : (this.parentElement?.closest(selector) ?? null);
  }
}
class Button extends Element {}
const view = { HTMLButtonElement: Button, HTMLElement: Element, Node: Element };

const releases: (() => void)[] = [];
afterEach(() => {
  for (const release of releases.splice(0)) {
    release();
  }
});

function setup(control: Element) {
  const surface = new Element();
  control.parentElement = surface;
  const label = new Element();
  label.parentElement = control;
  const run = vi.fn();
  let availability: ControlAvailability = { kind: "available" };
  releases.push(registerAdaActionRoot({ permits: () => true }, surface as unknown as HTMLElement));
  const options: AdaActionOptions = {
    click: { availability: () => availability, run },
    current: () => true,
    slopPx: () => 8,
  };
  const binding = bindAdaAction(options, control as unknown as HTMLElement);
  releases.push(() => binding.dispose());
  const resolve = (target: Element = label) =>
    resolveAdaForegroundAction(surface as unknown as HTMLElement, target)!;
  return {
    resolve,
    run,
    setAvailability: (next: ControlAvailability) => (availability = next),
  };
}

it("declares native activation for a registered button and dispatcher activation otherwise", () => {
  const button = setup(new Button());
  expect(button.resolve().native).toBe(true);
  expect(button.resolve().element).toBeInstanceOf(Button);
  const other = setup(new Element());
  expect(other.resolve().native).toBeUndefined();
});
