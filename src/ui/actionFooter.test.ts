import { afterEach, expect, it, vi } from "vitest";

import { type ActionFooterOptions, createActionFooter, createFooterFace } from "./actionFooter.ts";

vi.mock("./layoutDom/index.ts", () => ({
  VIEW_SCALE_EVENT: "ada-view-scale",
  readViewUnit: () => 2,
}));

// Lengths are CSS px at 2 CSS px per base px, so a 70 base px button reads 140.
class Node {
  readonly attributes = new Map<string, string>();
  readonly children: Node[] = [];
  className = "";
  clientWidth = 760;
  readonly dataset: Record<string, string> = {};
  hidden = false;
  parentElement: Node | null = null;
  readonly properties = new Map<string, string>();
  size = { height: 96, width: 0 };
  /** The height its label wraps to while its face is held narrower than it. */
  wrapped = 0;
  readonly style: Record<string, unknown> & {
    getPropertyValue(name: string): string;
    removeProperty(name: string): boolean;
    setProperty(name: string, value: string): void;
  } = {
    getPropertyValue: (name: string) => this.properties.get(name) ?? "",
    removeProperty: (name: string) => {
      delete this.style[name];
      return this.properties.delete(name);
    },
    setProperty: (name: string, value: string) => this.properties.set(name, value),
  };
  readonly classList = {
    add: (name: string) => {
      this.className = [...new Set([...this.className.split(" "), name])].filter(Boolean).join(" ");
    },
    remove: (name: string) => {
      this.className = this.className
        .split(" ")
        .filter((value) => value !== name)
        .join(" ");
    },
  };
  readonly ownerDocument: unknown;
  constructor(ownerDocument: unknown) {
    this.ownerDocument = ownerDocument;
  }
  get childNodes() {
    return this.children;
  }
  get nextSibling(): Node | null {
    const siblings = this.parentElement?.children ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  append(...nodes: Node[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  contains(node: Node | null): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  insertBefore(node: Node, reference: Node | null) {
    node.parentElement?.children.splice(node.parentElement.children.indexOf(node), 1);
    node.parentElement = this;
    const at = reference === null ? -1 : this.children.indexOf(reference);
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
    return node;
  }
  getClientRects() {
    return this.hidden || this.parentElement?.hidden ? [] : [this.size];
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  toggleAttribute(name: string, on: boolean) {
    if (on) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
  }
}

function setup(
  widths: readonly number[],
  roles: readonly ("primary" | "secondary")[],
  extra: Omit<ActionFooterOptions, "shown"> = {},
) {
  const view = Object.assign(new EventTarget(), {
    getComputedStyle: (node: Node) => ({
      boxSizing: "border-box",
      getPropertyValue: (name: string) =>
        name === "--ui-unit" ? "2" : node.style.getPropertyValue(name),
      height: `${node.parentElement?.style.width ? node.wrapped : node.size.height}px`,
      width: `${node.size.width}px`,
    }),
  });
  const document = {
    activeElement: null,
    createElement: () => new Node(document),
    defaultView: view,
  };
  const body = new Node(document);
  const buttons = widths.map((width) => {
    const button = new Node(document);
    button.size = { height: 96, width: width * 2 };
    return button;
  });
  let shown = true;
  const footer = createActionFooter(
    document as unknown as Document,
    { className: "ada-test-footer", ...extra, shown: () => shown },
    () =>
      buttons.map((button, index) => ({
        button: button as unknown as HTMLElement,
        role: roles[index]!,
      })),
  );
  const element = footer.element as unknown as Node;
  body.append(element);
  element.append(
    ...buttons.map(
      (button) => createFooterFace(button as unknown as HTMLElement) as unknown as Node,
    ),
  );
  const faces = buttons.map((button) => button.parentElement!);
  return {
    body,
    buttons,
    element,
    faces,
    footer,
    hide: () => {
      shown = false;
    },
    view,
  };
}

const box = (node: Node) =>
  ["x", "y", "width", "height"].map((field) => node.style.getPropertyValue(`--ui-action-${field}`));
const outsets = (node: Node) =>
  ["top", "right", "bottom", "left"].map((side) =>
    node.style.getPropertyValue(`--ui-action-outset-${side}`),
  );

afterEach(() => {
  vi.restoreAllMocks();
});

it("centres a sole action in a footer as wide as its face, with the face as its press area", () => {
  const f = setup([90], ["primary"]);
  expect(f.element.className).toBe("ada-action-footer ada-test-footer ui-action-group");
  expect(f.element.dataset.inkTop).toBe("0");
  expect(f.element.style.getPropertyValue("--ui-unit")).toBe("var(--ada-unit, 1)");
  expect(f.faces[0]!.className).toBe("ada-footer-face");
  f.footer.fit();
  expect(f.faces[0]!.className).toBe("ada-footer-face ui-action");
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("90");
  expect(f.element.style.getPropertyValue("--ui-action-group-height")).toBe("48");
  expect(f.element.getAttribute("data-ui-action-variant")).toBe("footer");
  expect(box(f.faces[0]!)).toEqual(["0", "0", "90", "48"]);
  expect(outsets(f.faces[0]!)).toEqual(["0", "0", "0", "0"]);
});

it("keeps faces in screen order and pins the primary right of the secondary, 16 apart", () => {
  const f = setup([70, 105], ["secondary", "primary"]);
  f.footer.fit();
  expect(f.element.children).toEqual(f.faces);
  expect(f.element.getAttribute("data-ui-action-axis")).toBe("row");
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("191");
  expect(box(f.faces[0]!)).toEqual(["0", "0", "70", "48"]);
  expect(box(f.faces[1]!)).toEqual(["86", "0", "105", "48"]);
});

it("moves a primary appended first after the secondary, so focus follows the row", () => {
  const f = setup([105, 70], ["primary", "secondary"]);
  f.footer.fit();
  expect(f.element.children).toEqual([f.faces[1], f.faces[0]]);
  expect(box(f.faces[1]!)).toEqual(["0", "0", "70", "48"]);
  expect(box(f.faces[0]!)).toEqual(["86", "0", "105", "48"]);
});

it("stacks at one width when the row does not fit, and overflows a face wider than the room", () => {
  const f = setup([70, 105], ["secondary", "primary"]);
  // 270 CSS px is 135 base px.
  f.body.clientWidth = 270;
  f.footer.fit();
  expect(f.element.getAttribute("data-ui-action-axis")).toBe("stack");
  expect(box(f.faces[0]!)).toEqual(["15", "0", "105", "48"]);
  expect(box(f.faces[1]!)).toEqual(["15", "56", "105", "48"]);
  f.body.clientWidth = 100;
  expect(() => f.footer.fit()).not.toThrow();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("105");
});

it("leaves a hidden action out of the row", () => {
  const f = setup([70, 105], ["secondary", "primary"]);
  f.faces[0]!.hidden = true;
  f.footer.fit();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("105");
  expect(box(f.faces[1]!)).toEqual(["0", "0", "105", "48"]);
  expect(box(f.faces[0]!)).toEqual(["", "", "", ""]);
  expect(f.faces[0]!.className).toBe("ada-footer-face ui-action");
});

it("waits for a laid-out visible button before arranging", () => {
  const f = setup([90], ["primary"]);
  f.buttons[0]!.size = { height: 0, width: 0 };
  expect(() => f.footer.fit()).not.toThrow();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("");
  f.faces[0]!.hidden = true;
  expect(() => f.footer.fit()).not.toThrow();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("");
  f.faces[0]!.hidden = false;
  f.buttons[0]!.size = { height: 96, width: 180 };
  f.footer.fit();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("90");
});

it("arranges only while shown, refits on view resizes and stops after disposal", () => {
  const f = setup([90], ["primary"]);
  f.hide();
  f.footer.fit();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("");
  const fresh = setup([90], ["primary"]);
  fresh.view.dispatchEvent(new Event("ada-view-scale"));
  expect(fresh.element.style.getPropertyValue("--ui-action-group-width")).toBe("90");
  fresh.buttons[0]!.size = { height: 96, width: 120 };
  fresh.view.dispatchEvent(new Event("resize"));
  expect(fresh.element.style.getPropertyValue("--ui-action-group-width")).toBe("60");
  fresh.footer.dispose();
  expect(box(fresh.faces[0]!)).toEqual(["", "", "", ""]);
  expect(fresh.faces[0]!.className).toBe("ada-footer-face");
  fresh.buttons[0]!.size = { height: 96, width: 200 };
  fresh.view.dispatchEvent(new Event("resize"));
  expect(fresh.element.style.getPropertyValue("--ui-action-group-width")).toBe("60");
});

it("wraps a face wider than the room at the room's width, at the height it measures there", () => {
  const f = setup([400], ["primary"], { room: () => 300, wrap: true });
  // Held at 300 base px (600 CSS px), the label takes two lines.
  f.buttons[0]!.wrapped = 192;
  f.footer.fit();
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("300");
  expect(box(f.faces[0]!)).toEqual(["0", "0", "300", "96"]);
  // The measurement releases the face and the group.
  expect(f.faces[0]!.style.width).toBeUndefined();
  expect(f.element.getAttribute("data-ui-action-measuring")).toBeNull();
  // A face that fits keeps its own size.
  const fits = setup([200], ["primary"], { room: () => 300, wrap: true });
  fits.footer.fit();
  expect(box(fits.faces[0]!)).toEqual(["0", "0", "200", "48"]);
});

it("fills its room with the fill option, a sole action centred in it", () => {
  const f = setup([90], ["primary"], { fill: true });
  f.footer.fit();
  // 760 CSS px is 380 base px.
  expect(f.element.style.getPropertyValue("--ui-action-group-width")).toBe("380");
  expect(box(f.faces[0]!)).toEqual(["145", "0", "90", "48"]);
});

it("takes its own arrangement: sizes, gaps and a stack at the room's width", () => {
  const arrange = vi.fn<NonNullable<ActionFooterOptions["arrange"]>>(
    (measured, room, heightAt) => ({
      axis: "stack",
      gap: { name: "test", row: 0, stack: 16 },
      sizes: [measured[0]!, { height: heightAt(1, room), width: measured[1]!.width }],
    }),
  );
  const f = setup([70, 105], ["secondary", "primary"], { arrange, fill: true, stackFill: true });
  f.buttons[1]!.wrapped = 120;
  f.footer.fit();
  expect(arrange).toHaveBeenCalledWith(
    [
      { height: 48, width: 70 },
      { height: 48, width: 105 },
    ],
    380,
    expect.any(Function),
  );
  expect(f.element.getAttribute("data-ui-action-axis")).toBe("stack");
  expect(f.element.getAttribute("data-ui-action-gap")).toBe("test");
  expect(box(f.faces[0]!)).toEqual(["0", "0", "380", "48"]);
  expect(box(f.faces[1]!)).toEqual(["0", "64", "380", "60"]);
  expect(f.element.children).toEqual(f.faces);
});
