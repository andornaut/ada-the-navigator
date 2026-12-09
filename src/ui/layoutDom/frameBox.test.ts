import type { Rect } from "@andornaut/game-kit/runtime/rect";
import type { FrameTurn } from "@andornaut/game-kit/runtime/view/pagePoint";
import { readFrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";
import { describe, expect, it } from "vitest";

import { frameBoxIn } from "./frameBox.ts";

// The computed transforms Chromium gives <body> under frameTurnLandscapeGame.css.
const TRANSFORM: Record<FrameTurn, string> = {
  0: "none",
  90: "matrix(6.12323e-17, 1, -1, 6.12323e-17, 396, 0)",
  [-90]: "matrix(6.12323e-17, -1, 1, 6.12323e-17, 0, 744)",
};

const pageRect = (box: Rect) => ({
  ...box,
  bottom: box.y + box.height,
  left: box.x,
  right: box.x + box.width,
  top: box.y,
});

// A page whose <body>, drawn at frame, is turned by turn.
function page(turn: FrameTurn, frame: Rect) {
  return {
    body: { getBoundingClientRect: () => pageRect(frame) },
    defaultView: { getComputedStyle: () => ({ transform: TRANSFORM[turn] }) },
  } as unknown as Document;
}

// An element of document drawn at box on the page.
function element(document: Document, box: Rect) {
  return { getBoundingClientRect: () => pageRect(box), ownerDocument: document } as Element;
}

describe("frame measurements", () => {
  it("measures an element in its host's frame from the host's top-left corner", () => {
    // A 744x396 frame turned onto a 396x744 page box below a 121 CSS px toolbar.
    const document = page(90, { height: 744, width: 396, x: 0, y: 121 });
    const host = element(document, { height: 744, width: 396, x: 0, y: 121 });
    const child = element(document, { height: 30, width: 28, x: 40, y: 300 });
    expect(frameBoxIn(readFrameAxes(document), host, child)).toEqual({
      height: 28,
      width: 30,
      x: 179,
      y: 328,
    });
  });
});
