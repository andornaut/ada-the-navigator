import { afterEach, expect, it, vi } from "vitest";

import { titleShipView } from "./start/index.ts";
import { jetPolygons, type TitleScreenArt } from "./start/titleScreen.ts";

afterEach(() => vi.unstubAllGlobals());

it("orders the keyline under the Title ship, the painted hull above front plumes, and masks the rest", () => {
  class Node {
    readonly attrs = new Map<string, string>();
    children: Node[] = [];
    style = { display: "" };
    readonly classes = new Set<string>();
    classList = { add: (...names: string[]) => names.forEach((n) => this.classes.add(n)) };
    readonly tag: string;
    constructor(tag: string) {
      this.tag = tag;
    }
    setAttribute(key: string, value: string) {
      this.attrs.set(key, value);
    }
    append(...nodes: Node[]) {
      this.children.push(...nodes);
    }
    replaceChildren(...nodes: Node[]) {
      this.children = nodes;
    }
  }
  vi.stubGlobal("document", {
    createElement: (tag: string) => new Node(tag),
    createElementNS: (_ns: string, tag: string) => new Node(tag),
  });
  const base: TitleScreenArt = {
    background: "",
    field: { at: { x: 0, y: 0 }, height: 1, url: "", width: 1 },
    jets: [
      {
        alpha: 1,
        color: 1,
        occluders: [
          [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
          ],
        ],
        points: [
          { x: 0, y: 0 },
          { x: 2, y: 2 },
          { x: 3, y: 0 },
        ],
        triangles: [
          [
            { x: 0, y: 0 },
            { x: 2, y: 2 },
            { x: 3, y: 0 },
          ],
        ],
      },
    ],
    keyline: 1.5,
    pivot: { x: 0.5, y: 0.5 },
    ships: new Map([
      [null, "classic.svg"],
      ["cobalt", "cobalt.svg"],
    ]),
    wordmark: { height: 1, url: "", width: 1 },
  };
  for (const inFront of [false, true]) {
    const art = { ...base, ...(inFront ? { frontJets: true as const } : {}) };
    const nodes = titleShipView(art, "cobalt") as unknown as Node[];
    const [plume] = jetPolygons(art);
    // The keyline first, under everything: the painted hull and every plume as one silhouette,
    // thresholded at alpha 0.5, grown by the keyline width and filled with ink.
    const keyline = nodes[0]!;
    expect(keyline.classes.has("ada-start-keyline")).toBe(true);
    const [defs, group] = keyline.children;
    const [solid, grown, ink, cut] = defs!.children[0]!.children;
    expect(solid!.attrs.get("in")).toBe("SourceAlpha");
    expect(solid!.children[0]!.attrs.get("tableValues")).toBe("0 1");
    expect(grown!.attrs.get("operator")).toBe("dilate");
    expect(grown!.attrs.get("radius")).toBe("1.5");
    expect(ink!.attrs.get("flood-color")).toBe("#181425");
    expect(cut!.attrs.get("operator")).toBe("in");
    expect(group!.attrs.get("filter")).toBe(`url(#${defs!.children[0]!.attrs.get("id")})`);
    expect(group!.children.map((n) => n.attrs.get("href") ?? n.attrs.get("points"))).toEqual([
      "cobalt.svg",
      plume!.points,
    ]);
    // The jets SVG behind, then the hull frame, then the front plumes.
    expect(nodes[1]!.children.filter((n) => n.tag === "polygon")).toEqual([]);
    expect(nodes[2]!.tag).toBe("img");
    const front = nodes[3]!;
    const triangle = front.children.find((n) => n.tag === "polygon")!;
    expect(triangle.attrs.get("points")).toBe(plume!.points);
    if (inFront) {
      expect(triangle.attrs.has("mask")).toBe(false);
      const tail = nodes[4]!;
      expect(tail.classes.has("ada-start-tail")).toBe(true);
      const image = tail.children.find((n) => n.tag === "image")!;
      expect(image.attrs.get("href")).toBe("cobalt.svg");
      expect(image.attrs.has("clip-path")).toBe(true);
      const region = tail.children[0]!.children[0]!.children[0]!;
      expect(region.attrs.get("points")).toBe(jetPolygons(art)[0]!.occluders![0]);
    } else {
      expect(triangle.attrs.get("mask")).toMatch(/^url\(/);
      expect(nodes).toHaveLength(4);
    }
  }
});
