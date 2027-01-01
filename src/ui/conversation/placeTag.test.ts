import { afterEach, describe, expect, it, vi } from "vitest";

import type { MapPlace } from "../../model/index.ts";
import { placeTag } from "./placeTag.ts";

class TagElement {
  children: TagElement[] = [];
  className = "";
  dataset: Record<string, string> = {};
  style = new Map<string, string>() as Map<string, string> & { setProperty?: unknown };
  textContent = "";
  constructor() {
    this.style.setProperty = (name: string, value: string) => this.style.set(name, value);
  }
  append(...nodes: TagElement[]) {
    this.children.push(...nodes);
  }
  setAttribute() {}
}

const place: MapPlace = {
  id: "growers",
  identified: true,
  job: false,
  kind: "destination",
  label: "Growers' Outpost",
  objective: false,
  symbol: "growers",
  travel: false,
  x: 0,
  y: 0,
};
const built = (tag: Parameters<typeof placeTag>[0]) => {
  vi.stubGlobal("document", { createElement: () => new TagElement() });
  return placeTag(tag) as unknown as TagElement;
};

afterEach(() => vi.unstubAllGlobals());

describe("the place tag", () => {
  it("draws the marker's icon and badge, then the name on its pill", () => {
    const [icon, name] = built({
      name: place.label,
      place: { ...place, friend: true, taskCategory: "story" },
    }).children;
    expect(icon!.style.get("--glyph")).toContain("map-growers");
    expect(icon!.style.get("--face")).toBe("#65c9bf");
    expect(icon!.children.map(({ className }) => className)).toEqual([
      "ada-place-tag-glyph",
      "ada-place-tag-friend",
    ]);
    expect(name!.textContent).toBe("Growers' Outpost");
  });

  it("is the ? alone for a place Ada has not identified", () => {
    const { children } = built({ place: { ...place, identified: false } });
    expect(children).toHaveLength(1);
    expect(children[0]!.style.get("--glyph")).toContain("map-unknown");
  });
});
