import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

it("takes selection and the long-press callout from the Kit's textSelection.css", () => {
  expect(css.trimStart()).toMatch(
    /^(?:\/\*[^]*?\*\/\s*)?@import "@andornaut\/game-kit\/runtime\/web\/ui\/dom\/textSelection\.css";/u,
  );
  expect(css).not.toMatch(/user-select|touch-callout/u);
});
