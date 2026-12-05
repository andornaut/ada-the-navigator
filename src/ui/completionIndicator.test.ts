import { afterEach, describe, expect, it, vi } from "vitest";

import {
  COMPLETION_INDICATOR,
  COMPLETION_INDICATOR_STYLE,
  createCompletionIndicator,
} from "./completionIndicator.ts";

class Indicator {
  className = "";
  textContent = "";
  readonly attributes = new Map<string, string>();
  setAttribute(key: string, value: string) {
    this.attributes.set(key, value);
  }
}

afterEach(() => vi.unstubAllGlobals());

describe("shared completion indicator", () => {
  it.each([false, true])("renders an actual check only for completion (%s)", (complete) => {
    vi.stubGlobal("document", { createElement: () => new Indicator() });
    const node = createCompletionIndicator("Objective", complete) as unknown as Indicator;
    expect(node.attributes.get("aria-checked")).toBe(String(complete));
    expect(node.attributes.get("aria-label")).toBe("Objective");
    expect(node.attributes.get("role")).toBe("checkbox");
    expect(node.attributes.get("aria-disabled")).toBe("true");
    expect(node.textContent).toBe(complete ? "✓" : "");
    expect(node.className).toBe("ada-completion");
    expect(COMPLETION_INDICATOR.complete).not.toBe(COMPLETION_INDICATOR.incomplete);
    expect(COMPLETION_INDICATOR_STYLE).toContain(`background:${COMPLETION_INDICATOR.complete}`);
    expect(COMPLETION_INDICATOR_STYLE).toContain(`solid ${COMPLETION_INDICATOR.incomplete}`);
  });
});
