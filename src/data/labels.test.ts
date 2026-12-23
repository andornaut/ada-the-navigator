import { describe, expect, it } from "vitest";

import { isLabelKey, labelKey, LABELS } from "./labels.ts";

describe("label names built at run time", () => {
  it("pass a declared name through", () => {
    expect(isLabelKey("dock")).toBe(true);
    expect(LABELS[labelKey("dock")]).toBe("Dock");
  });

  it("refuse an undeclared name and name it", () => {
    expect(isLabelKey("dokc")).toBe(false);
    // An inherited property is not a declared name.
    expect(isLabelKey("toString")).toBe(false);
    expect(() => labelKey("dokc")).toThrow(new RangeError("Unknown label name: dokc"));
  });
});
