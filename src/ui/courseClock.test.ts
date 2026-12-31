import { expect, it, vi } from "vitest";

import { createCourseClock } from "./courseClock.ts";

/** Records each text write a node takes. */
function fixture() {
  const writes: string[] = [];
  const element = () => {
    let text = "";
    return {
      append: vi.fn(),
      className: "",
      hidden: false,
      remove: vi.fn(),
      setAttribute: vi.fn(),
      get textContent() {
        return text;
      },
      set textContent(value: string) {
        text = value;
        writes.push(value);
      },
      toggleAttribute: vi.fn(),
    };
  };
  const status = { ...element(), ownerDocument: { createElement: element } };
  const clock = createCourseClock(status as unknown as HTMLElement);
  const [root] = status.append.mock.calls[0]! as [ReturnType<typeof element>];
  const parts = root.append.mock.calls[0]! as ReturnType<typeof element>[];
  writes.length = 0;
  return { clock, parts, root, writes };
}

it("writes only when a shown tenth changes", () => {
  const { clock, parts, root, writes } = fixture();
  expect(root.hidden).toBe(true);
  clock.show({ time: 0 });
  expect(root.hidden).toBe(false);
  expect(parts.map(({ hidden }) => hidden)).toEqual([false, false, true, true]);
  writes.length = 0;
  clock.show({ time: 0 });
  expect(writes).toEqual([]);
  clock.show({ time: 1 });
  clock.show({ time: 1 });
  expect(writes).toEqual(["0.1"]);
  clock.show({ best: 412, time: 1 });
  clock.show({ best: 412, time: 1 });
  expect(writes).toEqual(["0.1", "41.2"]);
  expect(parts.map(({ textContent }) => textContent)).toEqual(["Time", "0.1", "Best", "41.2"]);
  expect(parts.some(({ hidden }) => hidden)).toBe(false);
  clock.show(null);
  expect(root.hidden).toBe(true);
});
