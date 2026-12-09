// Focus order check (game-policies "Controls and input"): Tab moves through a surface's controls
// in the order they show, left to right in each row and rows top to bottom, with a modal's close
// X last. A browser check collects the surface's focusable controls and their boxes in the page
// (collectFocusTargets), orders them here (visualFocusOrder), then presses Tab through the
// surface (checkFocusOrder) and compares the focus it records with that order.

/** A control's box in CSS px, as getBoundingClientRect reports it. */
export interface FocusBox {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/** One focusable control on the surface. */
export interface FocusTarget {
  readonly box: FocusBox;
  /** Whether it is a modal's close X, which comes last. */
  readonly close: boolean;
  /** The index of the first group whose selector matches it, or -1 for none. */
  readonly group: number;
  /** Its key in the page: the value of data-focus-order-key. */
  readonly key: string;
  /** A readable name for reports: its action, tool, item, label or text. */
  readonly label: string;
}

/**
 * How a group orders its targets: `rows` left to right within each row, rows top to bottom;
 * `centres` by box centre top to bottom, then left to right (the Map's places); or `across` by
 * box centre left to right (the galaxy map's route markers).
 */
export type FocusGroupOrder = "across" | "centres" | "rows";

export interface FocusGroup {
  readonly order?: FocusGroupOrder;
  readonly selector: string;
}

/**
 * Groups for side-by-side columns, each read top to bottom and the columns left to right (Art's
 * Paused card, Ship card, Shop panes and Cheats): one per child of `container`, in DOM order.
 */
export function columnGroups(container: string, count = 4): FocusGroup[] {
  return Array.from({ length: count }, (_, index) => ({
    selector: `${container} > :nth-child(${index + 1}) *`,
  }));
}

const centreY = (box: FocusBox) => box.y + box.height / 2;
const centreX = (box: FocusBox) => box.x + box.width / 2;

/**
 * Targets in reading order: a target whose vertical centre lies within a row's first box joins
 * that row; rows run top to bottom and each row left to right.
 */
export function rowOrder<T extends { readonly box: FocusBox }>(targets: readonly T[]): T[] {
  const rows: { readonly bottom: number; readonly members: T[]; readonly top: number }[] = [];
  for (const target of [...targets].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)) {
    const centre = centreY(target.box);
    const row = rows.find(({ bottom, top }) => centre >= top && centre <= bottom);
    if (row) {
      row.members.push(target);
    } else {
      rows.push({ bottom: target.box.y + target.box.height, members: [target], top: target.box.y });
    }
  }
  return rows
    .sort((a, b) => a.top - b.top)
    .flatMap(({ members }) => members.sort((a, b) => a.box.x - b.box.x));
}

function centreOrder<T extends { readonly box: FocusBox }>(targets: readonly T[]): T[] {
  return [...targets].sort(
    (a, b) => centreY(a.box) - centreY(b.box) || centreX(a.box) - centreX(b.box),
  );
}

/**
 * The order Tab should take through targets: each group in turn, in its own order, then the
 * targets no group matched in row order, then the close X.
 */
export function visualFocusOrder(
  targets: readonly FocusTarget[],
  groups: readonly FocusGroup[] = [],
): FocusTarget[] {
  const open = targets.filter((target) => !target.close);
  const ordered = groups.flatMap(({ order = "rows" }, index) => {
    const members = open.filter((target) => target.group === index);
    return order === "centres"
      ? centreOrder(members)
      : order === "across"
        ? [...members].sort((a, b) => centreX(a.box) - centreX(b.box))
        : rowOrder(members);
  });
  const rest = open.filter((target) => target.group < 0 || target.group >= groups.length);
  return [...ordered, ...rowOrder(rest), ...rowOrder(targets.filter((target) => target.close))];
}

/**
 * In the page: marks and lists each focusable control under `scope` that Tab can reach (shown,
 * enabled, not inert or hidden, tabIndex at least 0), with its box, group and whether it is a
 * close X (`.ada-close`). Serializable for page.evaluate.
 */
export function collectFocusTargets({
  groups,
  scope,
}: {
  readonly groups: readonly string[];
  readonly scope: string;
}): FocusTarget[] {
  const FOCUSABLE =
    'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';
  for (const marked of document.querySelectorAll("[data-focus-order-key]")) {
    marked.removeAttribute("data-focus-order-key");
  }
  const roots = [...document.querySelectorAll<HTMLElement>(scope)];
  const seen = new Set<Element>();
  const elements = roots
    .flatMap((root) => [
      ...(root.matches(FOCUSABLE) ? [root] : []),
      ...root.querySelectorAll<HTMLElement>(FOCUSABLE),
    ])
    .filter((element) => {
      if (seen.has(element)) {
        return false;
      }
      seen.add(element);
      return (
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        element.closest("[hidden],[inert],[data-ui-pending]") === null &&
        element.getClientRects().length > 0 &&
        element.checkVisibility({ visibilityProperty: true })
      );
    });
  return elements.map((element, index) => {
    const key = `f${index}`;
    element.dataset.focusOrderKey = key;
    const rect = element.getBoundingClientRect();
    const label =
      element.dataset.action ??
      element.dataset.tool ??
      element.dataset.item ??
      element.dataset.questId ??
      element.getAttribute("aria-label") ??
      (element.textContent ?? "").trim().replace(/\s+/gu, " ").slice(0, 32);
    return {
      box: { height: rect.height, width: rect.width, x: rect.x, y: rect.y },
      close: element.matches(".ada-close"),
      group: groups.findIndex((selector) => element.matches(selector)),
      key,
      label: label || element.tagName.toLowerCase(),
    };
  });
}

/** The Playwright page calls checkFocusOrder makes. */
export interface FocusPage {
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<R>;
  keyboard: { press(key: string): Promise<void> };
}

/** One surface's check: the order it should take and the focus each key press reached. */
export interface FocusOrderResult {
  readonly actual: readonly string[];
  readonly expected: readonly string[];
  readonly key: string;
  readonly passed: boolean;
  readonly surface: string;
}

/** The keys that step focus back: from the first control they reach the last, then go on up. */
const BACK_KEYS = new Set(["ArrowLeft", "ArrowUp", "Shift+Tab"]);

/**
 * The order `key` should reach from the first of `order`: forward keys follow it, and back keys
 * (BACK_KEYS) wrap to the last and run back up, as the shared focus step does.
 */
export function keyFocusOrder<T>(order: readonly T[], key: string): T[] {
  return BACK_KEYS.has(key) && order.length > 0
    ? [order[0]!, ...order.slice(1).reverse()]
    : [...order];
}

/**
 * Presses `key` (Tab by default; the arrow keys step the same order) through the surface under
 * `scope` from its first control in visual order, once per further control, and compares each
 * focus reached with visualFocusOrder, read back up for a back key (keyFocusOrder); the close X
 * must come last. A focus outside the surface records the focused element's tag and action.
 */
export async function checkFocusOrder(
  page: FocusPage,
  surface: string,
  {
    groups = [],
    key = "Tab",
    scope,
  }: { readonly groups?: readonly FocusGroup[]; readonly key?: string; readonly scope: string },
): Promise<FocusOrderResult> {
  const targets = await page.evaluate(collectFocusTargets, {
    groups: groups.map(({ selector }) => selector),
    scope,
  });
  const order = keyFocusOrder(visualFocusOrder(targets, groups), key);
  const name = new Map(targets.map((target) => [target.key, target.label]));
  const expected = order.map(({ label }) => label);
  const focused = () =>
    page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return (
        active?.dataset.focusOrderKey ??
        `outside:${active?.tagName.toLowerCase() ?? "none"}:${active?.dataset.action ?? ""}`
      );
    }, undefined);
  // One key press per further target, each in turn, recording what it focused.
  const tabThrough = async (presses: number, seen: readonly string[]): Promise<string[]> => {
    if (presses === 0) {
      return [...seen];
    }
    await page.keyboard.press(key);
    return tabThrough(presses - 1, [...seen, await focused()]);
  };
  let actual: string[] = [];
  if (order.length > 0) {
    await page.evaluate(
      (key) => document.querySelector<HTMLElement>(`[data-focus-order-key="${key}"]`)?.focus(),
      order[0]!.key,
    );
    actual = await tabThrough(order.length - 1, [await focused()]);
  }
  const reached = actual.map((key) => name.get(key) ?? key);
  return {
    actual: reached,
    expected,
    key,
    passed: JSON.stringify(actual) === JSON.stringify(order.map(({ key }) => key)),
    surface,
  };
}
