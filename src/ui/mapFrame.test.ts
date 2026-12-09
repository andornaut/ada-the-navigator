import { expect, it } from "vitest";

import { mapCloseGeometry } from "./mapFrame.ts";

it("places the close target at the page safe rect's top-right corner with the face centred", () => {
  expect(mapCloseGeometry({ right: 0, top: 0 })).toEqual({
    face: { height: 24, width: 24, x: 28, y: 28 },
    press: { height: 48, width: 48, x: 16, y: 16 },
  });
  // A safe inset past the page inset moves the target in to the next whole base px.
  expect(mapCloseGeometry({ right: 43.4, top: 16.02 })).toEqual({
    face: { height: 24, width: 24, x: 56, y: 28 },
    press: { height: 48, width: 48, x: 44, y: 16 },
  });
});
