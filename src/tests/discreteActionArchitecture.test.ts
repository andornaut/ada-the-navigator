import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import {
  type DiscreteActionSource,
  scanDiscreteActionBindings as scanSingleSource,
  scanDiscreteActionProject,
} from "../../tools/discrete-action-architecture.ts";

it("accepts registered action construction and rejects a raw replacement instead of grandfathering a file", () => {
  expect(
    scanWithRegistry(
      "src/ui/newCard.ts",
      "adaRoot.bind({click: action, current, slopPx}, button);",
    ),
  ).toEqual([]);
  expect(
    scanWithRegistry("src/ui/newCard.ts", 'button.addEventListener("click", action);').map(
      (finding) => finding.kind,
    ),
  ).toEqual(["raw-discrete"]);
});
it.each([
  ["create()", "adaRoot.bind(options, button);", true],
  ["create()", "if (eligible) adaRoot.bind(options, button);", false],
  ["create()", "const deferred = () => adaRoot.bind(options, button);", false],
  ["async create()", "adaRoot.bind(options, button);", false],
  ["*create()", "adaRoot.bind(options, button);", false],
])("proves only immediate construction metadata in %s with %s", (method, binding, proven) => {
  const source = `
    const port = {
      ${method} {
        const button = document.createElement("button");
        ${binding}
        button.dataset.action = "run";
        return button;
      },
    };
  `;
  const findings = scanWithRegistry("src/ui/newCard.ts", source);
  expect(findings.map(({ kind }) => kind)).toEqual(
    proven ? [] : ["unbound-discrete", "unbound-discrete"],
  );
});
it("finds aliases, onclick forms and delegated glyph callbacks", () => {
  const source = [
    'const event = "click"; glyph.addEventListener(event, action);',
    'button.onclick = action; glyph["onclick"] = action;',
    'const props = {onClick: action}; glyph.setAttribute("onclick", "action()");',
  ].join("");
  expect(
    scanWithRegistry("src/game/glyph.ts", source).filter(
      (finding) => finding.kind === "raw-discrete",
    ),
  ).toHaveLength(5);
});
it("finds no listener in the root policy module and keeps gestures visible for review", () => {
  expect(scanDiscreteActionProject(canonicalBindings).findings).toEqual([]);
  expect(
    scanSingleSource(
      "src/ui/actions/actionRoot.ts",
      'function bypass(){element.addEventListener("click", action);}',
    )[0]?.kind,
  ).toBe("raw-discrete");
  expect(
    scanWithRegistry("src/ui/map.ts", 'node.addEventListener("pointerup", select);')[0]?.kind,
  ).toBe("gesture-review");
  expect(scanWithRegistry("src/ui/map.ts", "node.addEventListener(event, action);")[0]?.kind).toBe(
    "unresolved-event",
  );
});
it("rejects a Kit action root constructed outside Ada's root policy", () => {
  const kit =
    'import { createActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";';
  expect(
    scanWithRegistry("src/game/controls/index.ts", `${kit} createActionRoot(context, root);`).map(
      ({ kind }) => kind,
    ),
  ).toEqual(["legacy-root"]);
  expect(
    scanDiscreteActionProject([
      { ...actionRootModule, text: `${actionRootModule.text}\ncreateActionRoot(context, root);` },
    ]).findings,
  ).toEqual([]);
});

it("requires binding proof for new and disabled native controls independently of raw listeners", () => {
  for (const source of [
    'const button = document.createElement("button");',
    'const button = createButton("Later"); button.disabled = true;',
    'glyph.setAttribute("role", "button");',
    'const input = document.createElement("input"); input.type = "submit";',
    'const node = document.createElement("span"); node.dataset.action = "accept";',
    'button.setAttribute("type", "button");',
    'const button = ui.createButton("New");',
  ]) {
    expect(scanWithRegistry("new/consumer.ts", source).map((finding) => finding.kind)).toContain(
      "unbound-discrete",
    );
  }
  expect(
    scanWithRegistry(
      "new/consumer.ts",
      `
    const button = createButton("Run");
    adaRoot.bind({ click: action, current, slopPx }, button);
  `,
    ),
  ).toEqual([]);
});

it("follows a local binding wrapper without exempting similarly named raw callbacks", () => {
  expect(
    scanWithRegistry(
      "new/consumer.ts",
      `
    const register = (element, run) => adaRoot.bind({click: run, current, slopPx}, element);
    const button = createButton("Run");
    register(button, run);
  `,
    ),
  ).toEqual([]);
  expect(
    scanWithRegistry(
      "new/consumer.ts",
      `
    const register = (element, run) => element.addEventListener("click", run);
    const button = createButton("Run"); register(button, run);
  `,
    ).map((finding) => finding.kind),
  ).toEqual(["raw-discrete", "unbound-discrete"]);
});

it("does not borrow a binding from a shadowed element in another function", () => {
  const findings = scanWithRegistry(
    "new/consumer.ts",
    `
    function registered() { const button = createButton("A"); adaRoot.bind(options, button); }
    function missing() { const button = createButton("B"); }
  `,
  );
  expect(findings.map((finding) => finding.kind)).toEqual(["unbound-discrete"]);
  expect(findings[0]?.source).toContain('"B"');
});

it("distinguishes pure event suppressors from a suppressor that also invokes an action", () => {
  const benign = scanWithRegistry(
    "any/consumer.ts",
    `
    const suppress = event => { event.preventDefault(); event.stopPropagation(); };
    node.addEventListener("click", suppress);
  `,
  );
  expect(benign.map(({ classification, kind }) => ({ classification, kind }))).toEqual([
    { classification: "suppressor", kind: "non-action" },
  ]);
  for (const action of ["run()", "state.started = true", "started = true"]) {
    expect(
      scanWithRegistry(
        "any/consumer.ts",
        `
      node.addEventListener("click", event => { event.preventDefault(); ${action}; });
    `,
      )[0]?.kind,
    ).toBe("raw-discrete");
  }
});

function compatibilityClicks(after = "", mutate = (source: string) => source) {
  const source = mutate(`
    export function build() {
      const surface = document.createElement("div");
      let pending: number | null = null;
      surface.addEventListener("pointerdown", event => {
        if (arriving) {
          pending = event.pointerId;
          finish();
        } else if (pending === event.pointerId) {
          pending = null;
        }
      }, true);
      surface.addEventListener("click", event => {
        if (event.detail !== 0 && event.pointerId === pending) {
          pending = null;
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);
      ${after}
    }
  `);
  // This fixture has only native listeners and no imported action binding or factory.
  return scanSingleSource("src/ui/independent.ts", source).filter(({ source }) =>
    source.includes('addEventListener("click"'),
  );
}

it("recognizes a private pointer latch reset on a physical captured click", () => {
  expect(compatibilityClicks()).toEqual([
    expect.objectContaining({ classification: "suppressor", kind: "non-action" }),
  ]);
});

const legacyCompatibilitySource = `
  export function build() {
    const list = document.createElement("div");
    for (const node of [list]) {
      let dragged: number | undefined;
      let latest: number | undefined;
      node.addEventListener("pointerdown", event => {
        latest = event.pointerId;
        if (dragged === event.pointerId) {
          dragged = undefined;
        }
      });
      node.addEventListener("pointermove", event => {
        dragged = event.pointerId;
      });
      node.addEventListener("click", event => {
        const physical = typeof event.pointerId === "number" ? event.pointerId : latest;
        if (event.detail === 0 || dragged === undefined || physical !== dragged) {
          return;
        }
        dragged = undefined;
        event.preventDefault();
        event.stopPropagation();
      }, true);
      for (const type of ["pointerup", "pointercancel"] as const) {
        node.addEventListener(type, event => {
          if (type === "pointercancel" && dragged === event.pointerId) {
            dragged = undefined;
          }
        });
      }
    }
  }
`;

it("recognizes a legacy physical click tied to the same receiver's latest pointer", () => {
  const findings = scanWithRegistry("src/paging.ts", legacyCompatibilitySource);
  expect(findings.find(({ source }) => source.includes('addEventListener("click"'))).toMatchObject({
    classification: "suppressor",
    kind: "non-action",
  });
  expect(findings.filter(({ kind }) => kind === "gesture-review")).toHaveLength(3);
});

it.each([
  ["calls an action", "event.stopPropagation();", "event.stopPropagation(); activate();"],
  [
    "writes other state",
    "event.stopPropagation();",
    "event.stopPropagation(); state.changed = true;",
  ],
  [
    "evaluates a suppression argument",
    "event.stopPropagation();",
    "event.stopPropagation(activate());",
  ],
  [
    "calls suppression on a different receiver",
    "event.stopPropagation();",
    "audit.stopPropagation();",
  ],
  ["does not check for a physical click", "event.detail !== 0 && ", ""],
  [
    "rearms the latch",
    "pending = null;\n          event.preventDefault();",
    "pending = event.pointerId; event.preventDefault();",
  ],
  [
    "clears a different value",
    "pending = null;\n          event.preventDefault();",
    "other = null; event.preventDefault();",
  ],
  ["takes its pointer ID from a helper", "pending = event.pointerId;", "pending = readPointer();"],
  [
    "uses a latch read to gate an action",
    "pending === event.pointerId) {",
    "pending === event.pointerId && activate()) {",
  ],
  [
    "runs outside capture",
    "event.stopPropagation();\n        }\n      }, true);",
    "event.stopPropagation();\n        }\n      }, false);",
  ],
  ["listens on a non-DOM target", 'document.createElement("div")', "new FakeTarget()"],
] as const)("keeps a compatibility click blocking when it %s", (_case, before, next) => {
  expect(
    compatibilityClicks("", (text) => {
      expect(text).toContain(before);
      return text.replace(before, next);
    }).some(({ kind }) => kind === "raw-discrete"),
    next,
  ).toBe(true);
});

it.each([
  ["passes the latch to an action", "activate(pending);"],
  ["returns the latch in an object", "return { pending };"],
  ["reads the latch through eval", 'eval("activate(pending)");'],
  ["increments the latch", "++pending;"],
  ["replaces the listener method", "surface.addEventListener = intercept;"],
] as const)("keeps a compatibility click blocking when outside code %s", (_case, use) => {
  expect(compatibilityClicks(use)[0]?.kind, use).toBe("raw-discrete");
});

it("keeps legacy click latches blocking without an armed check or stable pointer provenance", () => {
  for (const [before, next] of [
    ["dragged === undefined || ", ""],
    [": latest;", ": selectPointer();"],
    ["latest = event.pointerId;", "latest = getPointer();"],
    ["event.stopPropagation();", "event.stopPropagation(); return dragged;"],
    [
      'type === "pointercancel" && dragged === event.pointerId',
      'dragged === event.pointerId && type === "pointercancel" && act()',
    ],
  ] as const) {
    const findings = scanWithRegistry(
      "src/paging.ts",
      legacyCompatibilitySource.replace(before, next),
    );
    expect(
      findings.find(({ source }) => source.includes('addEventListener("click"'))?.kind,
      next,
    ).toBe("raw-discrete");
  }
});

it("keeps mixed drag release actions blocking and classifies native value editing separately", () => {
  const findings = scanWithRegistry(
    "any/consumer.ts",
    `
    node.addEventListener("pointermove", event => { x = event.clientX; y = event.clientY; });
    node.addEventListener("pointerup", event => { if (!dragged) select(event); });
    input.addEventListener("input", event => { value = event.target.value; });
  `,
  );
  expect(findings.map(({ classification, kind }) => ({ classification, kind }))).toEqual([
    { classification: "drag-state", kind: "gesture-review" },
    { classification: "unclassified", kind: "gesture-review" },
    { classification: "editing-state", kind: "non-action" },
  ]);
  expect(
    scanWithRegistry(
      "any/consumer.ts",
      `
    input.addEventListener("input", event => { value = event.target.value; save(); });
  `,
    )[0]?.kind,
  ).toBe("unresolved-event");
});

it.each(["gotpointercapture", "lostpointercapture"])(
  "reviews a pointer capture callback that can activate an action (%s)",
  (event) => {
    const findings = scanSingleSource(
      "src/ui/consumer.ts",
      `
      const type = "${event}";
      screen.addEventListener(type, event => {
        event.preventDefault();
        select(event);
      });
    `,
    );
    expect(findings).toEqual([
      expect.objectContaining({ classification: "unclassified", kind: "gesture-review" }),
    ]);
  },
);

it("resolves event aliases in their lexical scope and leaves unknown keyboard actions open", () => {
  const findings = scanWithRegistry(
    "src/ui/statusPill.ts",
    `
    const event = "click";
    function drag() { const event = "pointerup"; node.addEventListener(event, select); }
    node.addEventListener(event, action);
    node.addEventListener("keydown", action);
  `,
  );
  expect(findings.map(({ kind }) => kind)).toEqual([
    "gesture-review",
    "raw-discrete",
    "gesture-review",
  ]);
});

it("resolves only the pinned Phaser lifecycle event exports", () => {
  const require = createRequire(import.meta.url);
  const phaser = dirname(require.resolve("phaser/package.json"));
  for (const [path, name] of [
    ["loader/events/ADD_EVENT.js", "addfile"],
    ["loader/events/FILE_COMPLETE_EVENT.js", "filecomplete"],
    ["renderer/events/RESTORE_WEBGL_EVENT.js", "restorewebgl"],
    ["scale/events/RESIZE_EVENT.js", "resize"],
    ["scene/events/PRE_RENDER_EVENT.js", "prerender"],
  ] as const) {
    const source = readFileSync(join(phaser, "src", path), "utf8");
    expect(/module\.exports = '([^']+)';/u.exec(source)?.[1]).toBe(name);
  }
  const { findings } = scanDiscreteActionProject([
    {
      path: "src/game/scene.ts",
      text: `
        import { Loader as AssetLoader, Renderer, Scale, Scenes, Input, type Loader as Erased } from "phaser";
        import { Loader } from "./fake.ts";
        scene.load.on(AssetLoader.Events.ADD, refresh);
        scene.load.on(AssetLoader.Events.FILE_COMPLETE, draw);
        scene.game.renderer.on(Renderer.Events.RESTORE_WEBGL, redraw);
        scene.scale.on(Scale.Events.RESIZE, resize);
        scene.events.on(Scenes.Events.PRE_RENDER, refresh);
        shadow.on(Loader.Events.FILE_COMPLETE, activate);
        surface.on(Erased.Events.FILE_COMPLETE, activate);
        surface.on(Input.Events.POINTER_UP, select);
        function local(Scale) { surface.on(Scale.Events.RESIZE, activate); }
        surface.on(Scenes.Events[name], activate);
      `,
    },
  ]);
  expect(findings.map(({ kind, source }) => [kind, source])).toEqual([
    ["unresolved-event", "shadow.on(Loader.Events.FILE_COMPLETE, activate)"],
    ["unresolved-event", "surface.on(Erased.Events.FILE_COMPLETE, activate)"],
    ["unresolved-event", "surface.on(Input.Events.POINTER_UP, select)"],
    ["unresolved-event", "surface.on(Scale.Events.RESIZE, activate)"],
    ["unresolved-event", "surface.on(Scenes.Events[name], activate)"],
  ]);
});

it("resolves immutable named event re-exports and keeps click and pointer actions blocking", () => {
  const eventSource = {
    path: "src/layout/events.ts",
    text: `
      export const VIEW_EVENT = "ada-view-scale";
      export const CLICK_EVENT = "click" as const, RELEASE_EVENT = "pointerup";
    `,
  };
  const result = scanDiscreteActionProject([
    eventSource,
    {
      path: "src/layout/index.ts",
      text: 'export { VIEW_EVENT as resized, CLICK_EVENT, RELEASE_EVENT } from "./events.ts";',
    },
    {
      path: "src/ui/surface.ts",
      text: `
        import { resized as VIEW_EVENT, CLICK_EVENT as selected, RELEASE_EVENT } from "../layout/index.ts";
        window.addEventListener(VIEW_EVENT, resize);
        button.addEventListener((selected), run);
        button.addEventListener(RELEASE_EVENT, select);
      `,
    },
  ]);
  expect(result.findings.map(({ kind, source }) => [kind, source])).toEqual([
    ["raw-discrete", "button.addEventListener((selected), run)"],
    ["gesture-review", "button.addEventListener(RELEASE_EVENT, select)"],
  ]);
});

it.each([
  ["dynamic", "export const EVENT = lookup();"],
  ["mutable", 'export let EVENT = "ada-view-scale"; EVENT = "click";'],
  ["private", 'const EVENT = "ada-view-scale";'],
  ["declaration-only", 'export declare const EVENT = "ada-view-scale";'],
  ["cycle", 'import { EVENT as alias } from "./surface.ts"; export const EVENT = alias;'],
  ["type-only re-export", 'export type { EVENT } from "./names.ts";'],
  ["wildcard re-export", 'export * from "./names.ts";'],
  ["external re-export", 'export { EVENT } from "external";'],
] as const)("leaves a named %s event import unresolved", (_case, text) => {
  const result = scanDiscreteActionProject([
    { path: "src/names.ts", text: 'export const EVENT = "click";' },
    { path: "src/events.ts", text },
    {
      path: "src/surface.ts",
      text: `
        import { EVENT as value } from "./events.ts";
        export const EVENT = value;
        button.addEventListener(value, run);
      `,
    },
  ]);
  expect(result.findings).toEqual([
    expect.objectContaining({
      kind: "unresolved-event",
      source: "button.addEventListener(value, run)",
    }),
  ]);
});

it("does not resolve type-only or lexically shadowed event imports", () => {
  const result = scanDiscreteActionProject([
    { path: "src/events.ts", text: 'export const LAYOUT = "ada-view-scale";' },
    {
      path: "src/shadows.ts",
      text: `
        import { LAYOUT, type LAYOUT as erased } from "./events.ts";
        window.addEventListener(LAYOUT, resize);
        element.on(erased, run);
        function parameter(LAYOUT) { element.on(LAYOUT, fromParameter); }
        try {} catch (LAYOUT) { element.on(LAYOUT, fromCatch); }
        const inner = function LAYOUT() { element.on(LAYOUT, fromNamedFunction); };
        switch (value) {
          case 0:
            let LAYOUT = getEvent();
            element.on(LAYOUT, fromSwitch);
        }
      `,
    },
  ]);
  expect(result.findings.map(({ kind, source }) => [kind, source])).toEqual([
    ["unresolved-event", "element.on(erased, run)"],
    ["unresolved-event", "element.on(LAYOUT, fromParameter)"],
    ["unresolved-event", "element.on(LAYOUT, fromCatch)"],
    ["unresolved-event", "element.on(LAYOUT, fromNamedFunction)"],
    ["unresolved-event", "element.on(LAYOUT, fromSwitch)"],
  ]);
});

const actionRootModule = {
  path: "src/ui/actions/actionRoot.ts",
  text: readFileSync(new URL("../ui/actions/actionRoot.ts", import.meta.url), "utf8"),
};
const canonicalActionFacade = {
  path: "src/ui/actions/index.ts",
  text: readFileSync(new URL("../ui/actions/index.ts", import.meta.url), "utf8"),
};
const canonicalBindings = [actionRootModule, canonicalActionFacade];

// Model the policy's export identities for synthetic consumers. The live-source cases and CLI
// fixture still scan Ada's actual policy and facade.
const registryBindings = [
  {
    path: actionRootModule.path,
    text: "export function adaActions() {}\nexport function createAdaActionRoot() {}",
  },
  {
    path: canonicalActionFacade.path,
    text: 'export { adaActions, createAdaActionRoot } from "./actionRoot.ts";',
  },
];

function registryImport(path: string): string {
  const relative = posix.relative(posix.dirname(path), canonicalActionFacade.path);
  const specifier = JSON.stringify(relative.startsWith(".") ? relative : `./${relative}`);
  return `import { adaActions } from ${specifier}; const adaRoot = adaActions(host); `;
}

function scanRegistryFixtures(inputs: readonly DiscreteActionSource[]) {
  return scanDiscreteActionProject([
    ...registryBindings,
    ...inputs.map(({ path, text }) => ({ path, text: registryImport(path) + text })),
  ]);
}

function scanWithRegistry(path: string, text: string) {
  return scanRegistryFixtures([{ path, text }]).findings.filter((finding) => finding.path === path);
}

const originFixture = `
  export function makePanel(host) {
    const button = document.createElement("button");
    register(host).bind({activate: () => updatePanel(), available}, button);
    button.dataset.action = "next";
    return {button};
  }
`;

it.each([
  ["direct alias", 'import { adaActions as register } from "./actions/actionRoot.ts";', true],
  ["facade alias", 'import { adaActions as register } from "./actions/index.ts";', true],
  ["same-named local", "function register() {}", false],
  ["wrong module", 'import { adaActions as register } from "./observe.ts";', false],
  ["type-only", 'import type { adaActions as register } from "./actions/index.ts";', false],
  ["re-export", 'import { adaActions as register } from "./barrel.ts";', true],
  ["unavailable", 'import { adaActions as register } from "./unavailable.ts";', false],
] as const)("requires a root factory value export for a %s", (_scenario, prefix, proven) => {
  const path = "src/ui/panel.ts";
  const result = scanDiscreteActionProject([
    ...canonicalBindings,
    { path: "src/ui/observe.ts", text: "export function adaActions() {}" },
    { path: "src/ui/barrel.ts", text: 'export {adaActions} from "./actions/actionRoot.ts";' },
    { path, text: prefix + originFixture },
  ]);
  expect(
    result.findings.filter((finding) => finding.path === path).map(({ kind }) => kind),
  ).toEqual(proven ? [] : ["unbound-discrete", "unbound-discrete"]);
  expect(
    result.factoryAssociations
      .filter((fact) => fact.path === path)
      .flatMap(({ members }) => members),
  ).toEqual(proven ? ["button"] : []);
});

const kitRootType =
  'import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";';

it.each([
  ["a Kit ActionRoot parameter", kitRootType, "function mount(root: ActionRoot) {", true],
  ["an optional ActionRoot", kitRootType, "function mount(root?: ActionRoot | undefined) {", true],
  [
    "the policy factory's return type",
    'import { adaActions } from "./actions/index.ts";',
    "function mount(root: ReturnType<typeof adaActions>) {",
    true,
  ],
  [
    "a typed options member",
    kitRootType,
    "interface Options { readonly actions: (host: HTMLElement) => ActionRoot }\n" +
      "function mount(options: Options) { const root = options.actions(host);",
    true,
  ],
  [
    "a destructured typed member",
    kitRootType,
    "function mount(holder: { actions?: ActionRoot }) { const { actions: root } = holder;",
    true,
  ],
  ["an untyped parameter", kitRootType, "function mount(root) {", false],
  [
    "a lookalike local type",
    "interface ActionRoot { bind(action: unknown, element: unknown): void }",
    "function mount(root: ActionRoot) {",
    false,
  ],
  [
    "a lookalike module type",
    'import type { ActionRoot } from "./fakeRoot.ts";',
    "function mount(root: ActionRoot) {",
    false,
  ],
] as const)("authenticates a root receiver declared as %s", (_label, imports, header, proven) => {
  const path = "src/ui/panel.ts";
  const text = `${imports}
    ${header}
      const button = document.createElement("button");
      root.bind(action, button);
      button.dataset.action = "run";
    }`;
  const findings = scanDiscreteActionProject([...canonicalBindings, { path, text }]).findings;
  expect(findings.map(({ kind }) => kind)).toEqual(
    proven ? [] : ["unbound-discrete", "unbound-discrete"],
  );
});

const actionFacade = {
  path: "src/ui/actions/forwardingFixture.ts",
  text: 'export {adaActions as useRoot} from "./actionRoot.ts";',
};

it.each([
  ["explicit alias", actionFacade.text, "", "", true],
  ["clause type only", actionFacade.text.replace("export {", "export type {"), "", "", false],
  ["lookalike", actionFacade.text.replace("./actionRoot.ts", "../fakeRoot.ts"), "", "", false],
  [
    "second facade",
    actionFacade.text.replace("./actionRoot.ts", "../extraFacade.ts"),
    "",
    "",
    false,
  ],
  ["star export", `${actionFacade.text} export * from "../fakeRoot.ts";`, "", "", false],
  ["duplicate name", actionFacade.text.repeat(2), "", "", false],
  [
    "facade replacement",
    'import {adaActions} from "./actionRoot.ts"; ' +
      "let useRoot = adaActions; useRoot = replacement; export {useRoot};",
    "",
    "",
    false,
  ],
  ["import reassignment", actionFacade.text, "register = replacement;", "", false],
  ["origin reassignment", actionFacade.text, "", "adaActions = replacement;", false],
] as const)("checks named root provenance for %s", (_label, facade, before, after, proven) => {
  const path = "src/ui/panel.ts";
  const result = scanDiscreteActionProject([
    { ...actionRootModule, text: actionRootModule.text + after },
    { ...actionFacade, text: facade },
    { path: "src/ui/fakeRoot.ts", text: "export function adaActions() {}" },
    {
      path: "src/ui/extraFacade.ts",
      text: 'export {adaActions} from "./actions/actionRoot.ts";',
    },
    {
      path,
      text: `import {useRoot as register} from "./actions/forwardingFixture.ts";${before}${originFixture}`,
    },
  ]);
  expect(
    result.findings.filter((finding) => finding.path === path).map(({ kind }) => kind),
  ).toEqual(proven ? [] : ["unbound-discrete", "unbound-discrete"]);
  expect(result.factoryAssociations.some((fact) => fact.path === path)).toBe(proven);
});

it("does not promote a lexically shadowed root or a disposer to a binding proof", () => {
  const path = "src/ui/panel.ts";
  const result = scanDiscreteActionProject([
    ...canonicalBindings,
    {
      path,
      text: `
      import { adaActions } from "./actions/index.ts";
      function fakeRegistry(adaRoot) {
        function register(button) { return adaRoot.bind(opts, button); }
        const button = createButton("Run");
        const binding = register(button);
        button.dataset.action = "wrong-wrapper";
        button.addEventListener("keydown", () => binding.activate());
      }
      function unprovenHandle(adaActions) {
        const button = createButton("Run");
        const binding = adaActions(host).bind(opts, button);
        button.dataset.action = "wrong-handle";
        button.addEventListener("keydown", () => binding.activate());
      }
    `,
    },
  ]);
  expect(
    result.findings.filter((finding) => finding.path === path).map(({ kind }) => kind),
  ).toEqual([
    "unbound-discrete",
    "unbound-discrete",
    "gesture-review",
    "unbound-discrete",
    "unbound-discrete",
    "gesture-review",
  ]);
});

it("does not authenticate a root from a lookalike adaActions export", () => {
  const external = "src/ui/unrelated.ts";
  const findings = scanDiscreteActionProject([
    ...canonicalBindings,
    {
      path: "src/ui/fakeActions.ts",
      text: "export function adaActions(element) { return element; }",
    },
    {
      path: external,
      text: `import { adaActions } from "./fakeActions.ts";
        const button = document.createElement("button");
        adaActions(host).bind(action, button);`,
    },
  ]).findings;
  expect(findings).toEqual([expect.objectContaining({ kind: "unbound-discrete", path: external })]);
});

function constructionFindings(path: string, text: string) {
  return scanWithRegistry(path, text);
}

const realSource = (path: string) => ({
  path,
  text: readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"),
});
const layoutPath = "src/ui/layoutTree.ts";
const layoutSource = realSource(layoutPath).text;
const textMetadata = "button.dataset.action = next.actionId";
const closeMetadata = "closeButton.dataset.action = next.closeAction";
const layoutFindings = (text: string) =>
  scanDiscreteActionProject([
    ...canonicalBindings,
    realSource("src/ui/modalClose.ts"),
    { path: layoutPath, text },
  ]).findings.filter(({ path }) => path === layoutPath);

it("proves retained text and close metadata on root factory controls", () => {
  expect(layoutFindings(layoutSource)).toEqual([]);
});

it.each([
  ["the text control is substituted", "const button = kit.element;", "const button = other;"],
  [
    "the text control comes from a lookalike root",
    "const kit = adaActions(root).button({",
    "const kit = lookalike(root).button({",
  ],
  [
    "the text control element is overwritten",
    "const button = kit.element;",
    "kit.element = other;\n  const button = kit.element;",
  ],
  [
    "the close target is substituted",
    "const closeButton = close.element;",
    "const closeButton = other;",
  ],
] as const)("keeps layout metadata open when %s", (_case, original, replacement) => {
  const source = layoutSource.replace(original, replacement);
  expect(source).not.toBe(layoutSource);
  expect(layoutFindings(source)).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      source: original.includes("close") ? closeMetadata : textMetadata,
    }),
  );
});

const closePath = "src/ui/modalClose.ts";
const closeSource = realSource(closePath).text;

it("associates the Kit close button a close constructor registers and returns, and only that", () => {
  const proven = scanDiscreteActionProject([
    ...canonicalBindings,
    { path: closePath, text: closeSource },
  ]);
  expect(proven.findings).toEqual([]);
  expect(proven.factoryAssociations).toEqual([
    expect.objectContaining({ exportName: "createStandardCloseAction", members: ["element"] }),
  ]);
  const lookalike = closeSource.replace("actions.bindView(view)", "lookalike.bindView(view)");
  expect(lookalike).not.toBe(closeSource);
  const open = scanDiscreteActionProject([
    ...canonicalBindings,
    { path: closePath, text: lookalike },
  ]);
  expect(open.factoryAssociations).toEqual([]);
  expect(open.findings).toHaveLength(2);
  expect(open.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        evidence: "Kit close button not registered on an action root with bindView",
        kind: "unbound-discrete",
      }),
      expect.objectContaining({
        kind: "unbound-discrete",
        source: "button.dataset.action = action",
      }),
    ]),
  );
});

// A HUD disc from the root factory, whose element carries action metadata.
const factoryDisc = `
  export function mountDisc(options) {
    const kit = adaRoot.hudDisc({ getAction });
    const button = kit.element;
    button.dataset.action = options.action;
    return button;
  }
`;

it.each([
  ["", ""],
  ["const button = kit.element;", 'const button = document.createElement("button");'],
  ["const kit = adaRoot.hudDisc({", "const kit = options.disc({"],
] as const)(
  "proves a HUD disc's metadata only on the root factory element (%s)",
  (original, replacement) => {
    const text = original ? factoryDisc.replace(original, replacement) : factoryDisc;
    expect(text === factoryDisc).toBe(original === "");
    const metadata = scanWithRegistry("src/ui/discFixture.ts", text).filter(
      ({ source: found }) => found === "button.dataset.action = options.action",
    );
    expect(metadata).toHaveLength(original ? 1 : 0);
  },
);

const navigationPath = "src/ui/pauseButton.ts";
const navigationSource = realSource(navigationPath).text;

it.each([
  ["", "", 0],
  ["unbind = actions.bindView(kit);", "unbind = () => {};", 1],
  ["unbind = actions.bindView(kit);", "unbind = options.bindView(kit);", 1],
] as const)(
  "binds the Kit navigation disc only through its action root's bindView (%s)",
  (original, replacement, findings) => {
    const text = original ? navigationSource.replace(original, replacement) : navigationSource;
    expect(text === navigationSource).toBe(original === "");
    const found = scanDiscreteActionProject([
      ...canonicalBindings,
      { path: navigationPath, text },
    ]).findings;
    expect(found).toEqual(
      Array.from({ length: findings }, () =>
        expect.objectContaining({
          evidence: "Kit control constructed outside an action root factory",
          kind: "unbound-discrete",
        }),
      ),
    );
  },
);

it.each([
  ["button", "control.element", true],
  ["formRow", "control.element", true],
  ["hudDisc", "control.element", true],
  ["pager", "control.previous.element", true],
  ["pager", "control.next.element", true],
  ["pager", "control.element", false],
  ["share", "control.element", false],
] as const)("binds the %s factory's %s", (factory, member, proven) => {
  const text = `
    export function mount(host) {
      const control = adaRoot.${factory}({ getAction });
      const element = ${member} as HTMLButtonElement;
      element.dataset.action = "run";
      const update = () => { element.dataset.action = "again"; };
      return { element, update };
    }
  `;
  const result = scanRegistryFixtures([{ path: "src/ui/control.ts", text }]);
  expect(result.findings.map(({ kind }) => kind)).toEqual(
    proven ? [] : ["unbound-discrete", "unbound-discrete"],
  );
  expect(result.factoryAssociations.flatMap(({ members }) => members)).toEqual(
    proven ? ["element"] : [],
  );
});

it.each([
  ["a mutable alias", "let element = control.element; element = next;"],
  ["a conditional factory", "const element = (ready ? control : other).element;"],
  ["a factory outside the root", "const element = createControl().element;"],
] as const)("keeps root factory metadata open through %s", (_case, alias) => {
  const text = `
    function mount() {
      const control = adaRoot.button({ getAction });
      ${alias}
      element.dataset.action = "run";
    }
  `;
  expect(scanWithRegistry("src/ui/control.ts", text).map(({ kind }) => kind)).toEqual([
    "unbound-discrete",
  ]);
});

it.each([
  ["createButton", "button"],
  ["createHudDisc", "hudDisc"],
  ["createFormRow", "formRow"],
  ["createPager", "pager"],
  ["createNavigationButton", "navigationControl"],
  ["createNavigationDisc", "navigationControl"],
] as const)("reports a Kit %s constructed outside an action root", (name, module) => {
  const text = `import { ${name} } from "@andornaut/game-kit/runtime/web/ui/dom/${module}";
    const control = ${name}(document, { getAction });`;
  expect(scanWithRegistry("src/ui/control.ts", text)).toEqual([
    expect.objectContaining({
      evidence: "Kit control constructed outside an action root factory",
      kind: "unbound-discrete",
    }),
  ]);
});

const rawRowPath = "src/ui/inventoryFixture.ts";
const rawRowSource = `
  function inventoryRow(row) {
    const line = document.createElement("button");
    line.type = "button";
    const binding = adaRoot.bind({ click: { run: () => onItem(row, line) } }, line);
    line.className = "inventory-row";
    return { element: line, dispose() { binding.dispose(); } };
  }
`;

it("accepts pre-bind metadata and catches a native click bypass on an early return", () => {
  const metadata = 'line.type = "button"';
  expect(constructionFindings(rawRowPath, rawRowSource)).toEqual([]);
  const bypass = rawRowSource.replace(
    `${metadata};`,
    `${metadata};
     if (legacy()) {
       document.body.append(line);
       line.addEventListener("click", () => onItem(row, line));
       return line;
     }`,
  );
  expect(bypass).not.toBe(rawRowSource);
  expect(
    constructionFindings(rawRowPath, bypass).map(({ kind, source }) => [kind, source]),
  ).toEqual([
    ["unbound-discrete", 'document.createElement("button")'],
    ["unbound-discrete", metadata],
    ["raw-discrete", 'line.addEventListener("click", () => onItem(row, line))'],
  ]);
});

it.each([
  'line.className = "inventory-row ada-button"',
  'line.classList.add("ada-button")',
  'line.setAttribute("class", "ada-button")',
])("reports a bound raw standard button when a native inventory row uses %s", (replacement) => {
  const bypass = rawRowSource.replace('line.className = "inventory-row"', replacement);
  expect(bypass).not.toBe(rawRowSource);
  expect(constructionFindings(rawRowPath, bypass)).toEqual([
    expect.objectContaining({ kind: "raw-standard-button", path: rawRowPath, source: replacement }),
  ]);
});

it("reports a bound raw Close using only the standard icon skin", () => {
  const path = "src/ui/rawCloseFixture.ts";
  const closeClass = 'button.className = "ada-close"';
  const source = `
    function closeButton(onClose) {
      const button = document.createElement("button");
      const binding = adaRoot.bind({ click: { run: () => onClose() } }, button);
      button.type = "button";
      button.dataset.action = "close";
      ${closeClass};
      return { element: button, dispose() { binding.dispose(); } };
    }
  `;
  expect(constructionFindings(path, source)).toEqual([
    expect.objectContaining({ kind: "raw-standard-button", path, source: closeClass }),
  ]);
});

function constructWith(
  prelude = "",
  between = "",
  bind = "adaRoot.bind({ click: { run: () => act() } }, control)",
) {
  return `
    function build() {
      ${prelude}
      const control = document.createElement("button");
      control.type = "button";
      control.dataset.action = "select-row";
      ${between}
      const registration = ${bind};
      return control;
    }
  `;
}

it("covers consecutive literal metadata on another fresh node before its canonical registration", () => {
  expect(constructionFindings("src/otherSurface.ts", constructWith())).toEqual([]);
});

it.each([
  ["shadowed root", "const adaRoot = fake;", "", "adaRoot.bind({}, control)"],
  ["different node", "", "", "adaRoot.bind({}, sibling)"],
  ["shadowed receiver", "const document = alternate;", "", "adaRoot.bind({}, control)"],
  ["call receiver", "", "", "fake.adaRoot.bind({}, control)"],
  ["attached node", "", "root.append(control);", "adaRoot.bind({}, control)"],
  ["escaped options", "", "", "adaRoot.bind({ click: expose(control) }, control)"],
  ["conditional bind", "", "", "enabled && adaRoot.bind({}, control)"],
] as const)("keeps pre-bind metadata open for a %s", (_case, prelude, between, bind) => {
  const result = constructionFindings("src/otherSurface.ts", constructWith(prelude, between, bind));
  expect(result).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'control.type = "button"' }),
  );
  expect(result).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      source: 'control.dataset.action = "select-row"',
    }),
  );
});

it("does not extend pre-bind proof through a destructured cleanup handle", () => {
  const source = constructWith()
    .replace("const registration =", "const { dispose } =")
    .replace("return control", "dispose(); return control");
  expect(constructionFindings("src/otherSurface.ts", source)).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'control.type = "button"' }),
  );
});

it("does not exempt a callback because it is named continuous, drag, or editing", () => {
  for (const callback of ["continuous", "drag", "editing"]) {
    const findings = scanWithRegistry(
      "src/ui/actions/pressScope.ts",
      `
      function ${callback}(event) { event.preventDefault(); runAction(); }
      node.addEventListener("pointerup", ${callback});
    `,
    );
    expect(findings[0]?.kind).toBe("gesture-review");
    expect(findings[0]?.classification).toBe("unclassified");
  }
});

it.each([
  ['const button = createButton("Run"); adaRoot.bind(options, button);', 0, true],
  ['node.addEventListener("click", run);', 1, false],
] as const)("uses the real CLI exit contract for %s", (text, status, imported) => {
  const project = mkdtempSync(join(tmpdir(), "discrete-action-cli-"));
  mkdirSync(join(project, "src"));
  const consumer = "src/consumer.ts";
  writeFileSync(join(project, consumer), imported ? registryImport(consumer) + text : text);
  if (imported) {
    for (const { path, text: module } of canonicalBindings) {
      mkdirSync(join(project, dirname(path)), { recursive: true });
      writeFileSync(join(project, path), module);
    }
  }
  const report = join(project, "report.json");
  const cli = fileURLToPath(new URL("../../tools/check-discrete-actions.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [cli, "--report", report], {
    cwd: project,
    encoding: "utf8",
    timeout: 10_000,
  });
  expect(result.error).toBeUndefined();
  expect(result.status, result.stderr).toBe(status);
  const facts = JSON.parse(readFileSync(report, "utf8"));
  expect(facts.blocking).toBe(status);
  expect(facts.status).toBe(status === 1 ? "OPEN" : "CLOSED_LOCAL_STATIC_CHECKS");
  expect(facts.inputs).toEqual(
    [consumer, ...(imported ? canonicalBindings.map(({ path }) => path) : [])].map((path) => ({
      path,
      sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    })),
  );
});

it("associates exported bound factory returns through renamed imports without exempting raw factories", () => {
  const sources = [
    {
      path: "src/factory.ts",
      text: `
      export function make() { const element = createButton("Run");
        adaRoot.bind(options, element); return element; }
    `,
    },
    {
      path: "src/consumer.ts",
      text: `
      import {make as native} from "./factory.ts";
      const element = native(); element.dataset.action = "run";
    `,
    },
  ];
  const project = scanRegistryFixtures(sources);
  expect(project.findings).toEqual([]);
  expect(project.factoryAssociations).toEqual([
    expect.objectContaining({ exportName: "make", members: [""], path: "src/factory.ts" }),
  ]);
  const raw = scanRegistryFixtures([
    {
      ...sources[0]!,
      text: 'export function make() { const element = createButton("Run"); return element; }',
    },
    sources[1]!,
  ]);
  expect(raw.factoryAssociations).toEqual([]);
  expect(raw.findings.filter(({ kind }) => kind === "unbound-discrete")).toHaveLength(2);
});

it("associates only the returned bound member across factory chains", () => {
  const result = scanRegistryFixtures([
    {
      path: "src/a.ts",
      text: `export function make() { const button = createButton("Run");
      adaRoot.bind(options, button); return button; }`,
    },
    {
      path: "src/b.ts",
      text: `import {make} from "./a.ts";
      export function wrap() { const button = make(); return {button, label: document.createElement("p")}; }`,
    },
    {
      path: "src/c.ts",
      text: `import {wrap} from "./b.ts";
      const control = wrap(); control.button.dataset.action = "run"; control.label.dataset.action = "missing";`,
    },
  ]);
  expect(result.findings).toEqual([
    expect.objectContaining({
      kind: "unbound-discrete",
      path: "src/c.ts",
      source: 'control.label.dataset.action = "missing"',
    }),
  ]);
  expect(
    result.factoryAssociations.find(({ exportName }) => exportName === "wrap")?.members,
  ).toEqual(["button"]);
});

it.each([
  "if (flag) adaRoot.bind(options, button); return button;",
  "if (flag) return button; adaRoot.bind(options, button); return button;",
  "const action = adaRoot.bind(options, button); action.dispose(); return button;",
])("keeps conditional or disposed factory registrations open: %s", (tail) => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make(){const button = createButton("Run"); ${tail}}`,
    },
    {
      path: "src/consumer.ts",
      text: `import {make} from "./factory.ts";
      const control = make(); control.dataset.action = "run";`,
    },
  ]);
  expect(result.factoryAssociations).toEqual([]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/consumer.ts" }),
  );
});

it("distinguishes root assertBound sites from unresolved and lookalike audits", () => {
  const path = "src/ui/assertionConsumer.ts";
  const result = scanDiscreteActionProject([
    ...canonicalBindings,
    { path: "src/ui/observe.ts", text: "export function adaActions(panel) { return panel; }" },
    {
      path,
      text: `import { adaActions as roots } from "./actions/index.ts";
        import { adaActions } from "./observe.ts";
        roots(panel).assertBound(panel);
        const actions = roots(panel);
        actions.assertBound();
        adaActions(panel).assertBound(panel);
        function shadow(actions) { actions.assertBound(panel); }
        const repaint = { assertBound() {} };
        repaint.assertBound();
        actions.assertBound(panel, extra);
        actions?.assertBound(panel);
        actions.assertBindings(panel);`,
    },
  ]);
  expect(result.runtimeAssertions).toEqual([
    { kind: "live-root", line: 3, path, source: "roots(panel).assertBound(panel)" },
    { kind: "live-root", line: 5, path, source: "actions.assertBound()" },
  ]);
  expect(result.unresolvedRuntimeAssertions.map(({ source }) => source)).toEqual([
    "adaActions(panel).assertBound(panel)",
    "actions.assertBound(panel)",
    "repaint.assertBound()",
    "actions.assertBound(panel, extra)",
    "actions?.assertBound(panel)",
  ]);
});

it.each([
  ["src/ui/crash/crashScreen.ts", "completed.root.assertBound()"],
  ["src/ui/loading/loadingFailure.ts", "recovery.assertBound()"],
] as const)("resolves the recovery root assertion in %s", (path, site) => {
  const result = scanDiscreteActionProject([...canonicalBindings, realSource(path)]);
  expect(result.unresolvedRuntimeAssertions).toEqual([]);
  expect(result.runtimeAssertions).toContainEqual(
    expect.objectContaining({ kind: "live-root", path, source: site }),
  );
});

it("retains construction findings when a control escapes before a genuine conditional assertion", () => {
  const path = "src/ui/assertionConsumer.ts";
  const result = scanRegistryFixtures([
    {
      path,
      text: `
        export function createPanel() {
          const button = document.createElement("button");
          button.dataset.action = "unbound";
          root.append(button);
          if (early) { return button; }
          if (check) { adaRoot.assertBound(root); }
          adaRoot.assertBound(button);
          recovery.assertBound();
          return button;
        }
      `,
    },
  ]);
  expect(result.runtimeAssertions.map(({ kind, source }) => [kind, source])).toEqual([
    ["live-root", "adaRoot.assertBound(root)"],
    ["live-root", "adaRoot.assertBound(button)"],
  ]);
  expect(result.unresolvedRuntimeAssertions.map(({ source }) => source)).toEqual([
    "recovery.assertBound()",
  ]);
  expect(result.findings.map(({ kind, source }) => [kind, source])).toEqual([
    ["unbound-discrete", 'document.createElement("button")'],
    ["unbound-discrete", 'button.dataset.action = "unbound"'],
  ]);
  expect(result.factoryAssociations).toEqual([]);
});

it("proves focus-only keyboard effects from the public focus contract, not a similarly named callback", () => {
  expect(
    scanWithRegistry(
      "src/keyboard.ts",
      `
    import {focusTarget as focus} from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
    node.addEventListener("keydown", event => { event.preventDefault(); focus(button); });
  `,
    ),
  ).toEqual([expect.objectContaining({ classification: "keyboard-focus", kind: "non-action" })]);
  for (const extra of ["runAction();", 'state.page = "next";']) {
    expect(
      scanWithRegistry(
        "src/keyboard.ts",
        `
      import {focusTarget} from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
      node.addEventListener("keydown", event => { focusTarget(button); ${extra} });
    `,
      )[0]?.kind,
    ).toBe("gesture-review");
  }
  expect(
    scanWithRegistry(
      "src/keyboard.ts",
      `
    function focusTarget(element) { choose(element); }
    node.addEventListener("keydown", () => focusTarget(button));
  `,
    )[0]?.kind,
  ).toBe("gesture-review");
});

const focusOrderCallback = `
  import {focusTarget} from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
  const screen = document.createElement("div");
  const tools = document.createElement("div");
  const places = document.createElement("div");
  const close = document.createElement("div");
  screen.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const order = [
      ...tools.querySelectorAll<HTMLButtonElement>("button"),
      close,
      ...places.querySelectorAll<HTMLButtonElement>("button"),
    ];
    const targets = order.filter(button => !button.closest("[hidden]") && !button.hidden);
    if (targets.length === 0) return;
    event.preventDefault();
    const at = targets.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.shiftKey ? -1 : 1;
    const next = at < 0 ? (event.shiftKey ? targets.length - 1 : 0) : at + step;
    focusTarget(targets[(next + targets.length) % targets.length]!);
  });
`;

it("proves keyboard focus from native queries, a visibility filter and local array navigation", () => {
  expect(scanWithRegistry("src/focusOrder.ts", focusOrderCallback)).toEqual([
    expect.objectContaining({ classification: "keyboard-focus", kind: "non-action" }),
  ]);
});

it.each([
  ["!button.hidden", "visible(button)"],
  ["!button.hidden", "(button.hidden = false)"],
  ["!button.hidden", "(event.stopImmediatePropagation(), !button.hidden)"],
  ["screen.addEventListener", "tools.querySelectorAll = choose; screen.addEventListener"],
  ["screen.addEventListener", "Element.prototype.closest = choose; screen.addEventListener"],
  ["event.preventDefault();", "event.preventDefault(); choose(close);"],
  ["event.preventDefault();", "suppressAndActivate(event);"],
  [
    'document.createElement("div");\n  screen.addEventListener',
    "fakeElement();\n  screen.addEventListener",
  ],
])("keeps an unproved focus-order callback blocking (%s → %s)", (before, after) => {
  const mutated = focusOrderCallback.replace(before, after);
  expect(mutated).not.toBe(focusOrderCallback);
  expect(scanWithRegistry("src/focusOrder.ts", mutated)).toEqual([
    expect.objectContaining({ kind: "gesture-review" }),
  ]);
});

it("keeps native keyboard event suppression with a focus order in the focus category", () => {
  const suppressed = focusOrderCallback.replace(
    "event.preventDefault();",
    "event.preventDefault(); event.stopPropagation();",
  );
  expect(scanWithRegistry("src/focusOrder.ts", suppressed)).toEqual([
    expect.objectContaining({ classification: "keyboard-focus", kind: "non-action" }),
  ]);
});

it("distinguishes root foreground activation from a second direct action callback", () => {
  const registered = `const button = createButton("Run");
    adaRoot.bind(options, button);`;
  for (const activation of [
    "adaRoot.resolveForeground(button)?.activate();",
    "const action = adaRoot.resolveForeground(event.target); action?.activate();",
  ]) {
    expect(
      scanWithRegistry(
        "src/keyboard.ts",
        `${registered}
      button.addEventListener("keydown", event => { event.preventDefault(); ${activation} });
    `,
      ),
    ).toEqual([
      expect.objectContaining({ classification: "registered-keyboard", kind: "registered-action" }),
    ]);
  }
  for (const activation of [
    "adaRoot.resolveForeground(button)?.activate(); runAgain();",
    "lookalike.resolveForeground(button)?.activate();",
  ]) {
    expect(
      scanWithRegistry(
        "src/keyboard.ts",
        `${registered}
      button.addEventListener("keydown", event => { ${activation} });
    `,
      )[0]?.kind,
    ).toBe("gesture-review");
  }
});

it("keeps state-latching and mixed drag callbacks open instead of granting continuous exemptions", () => {
  const findings = scanWithRegistry(
    "src/input.ts",
    `
    const keys = new Set();
    window.addEventListener("keydown", event => keys.add(event.code));
    window.addEventListener("keyup", event => { keys.delete(event.code); use(); });
    node.addEventListener("pointermove", event => { x = event.clientX; });
    node.addEventListener("pointerup", () => select());
  `,
  );
  expect(findings.map(({ classification, kind }) => ({ classification, kind }))).toEqual([
    { classification: "continuous-state", kind: "gesture-review" },
    { classification: "unclassified", kind: "gesture-review" },
    { classification: "drag-state", kind: "gesture-review" },
    { classification: "unclassified", kind: "gesture-review" },
  ]);
});

it("does not let a root binding excuse an extra native action listener", () => {
  const findings = scanWithRegistry(
    "src/factoryConsumer.ts",
    `
    const button = createButton("Run");
    adaRoot.bind({ activate, available }, button);
    button.addEventListener("click", runAgain);
  `,
  );
  expect(findings.map(({ kind }) => kind)).toEqual(["raw-discrete"]);
});

it("does not propagate a mutable returned identity from an earlier registration", () => {
  const project = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make() {
      let button = createButton("Old"); adaRoot.bind(options, button);
      button = createButton("Replacement"); return button;
    }`,
    },
    {
      path: "src/use.ts",
      text: `import {make} from "./factory.ts";
      const button = make(); button.dataset.action = "replacement";`,
    },
  ]);
  expect(project.factoryAssociations).toEqual([]);
  expect(project.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/use.ts" }),
  );
});

const registeredFactory = {
  path: "src/factory.ts",
  text: `
  export function make() { const button = createButton("Run");
    adaRoot.bind(options, button); return button; }
`,
};

it.each([
  'let button = make(); button = rawButton; button.dataset.action = "run";',
  'const button = make(); button.remove(); button.dataset.action = "run";',
])("rejects replaced or removed factory identities: %s", (text) => {
  const project = scanRegistryFixtures([
    registeredFactory,
    { path: "src/use.ts", text: `import {make} from "./factory.ts"; ${text}` },
  ]);
  expect(project.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/use.ts" }),
  );
});

it("does not retain binding proof after direct eager disposal", () => {
  const findings = scanWithRegistry(
    "src/use.ts",
    `
    const button = createButton("Run"); const binding = adaRoot.bind(options, button);
    binding.dispose(); button.dataset.action = "run";
  `,
  );
  expect(findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action = "run"' }),
  );
});

it("does not borrow a same-module factory summary through a shadowed parameter or variable", () => {
  for (const declaration of [
    'function use(make) { const button = make(); button.dataset.action = "run"; }',
    'function use() { const make = rawFactory; const button = make(); button.dataset.action = "run"; }',
    "export function wrap(make) { const button = make(); return button; }",
  ]) {
    const result = scanRegistryFixtures([
      { path: "src/factory.ts", text: registeredFactory.text + declaration },
      {
        path: "src/use.ts",
        text: `import {wrap} from "./factory.ts";
        const button = wrap(rawFactory); button.dataset.action = "run";`,
      },
    ]);
    expect(result.factoryAssociations.some(({ exportName }) => exportName === "wrap")).toBe(false);
    expect(result.findings.some(({ kind }) => kind === "unbound-discrete")).toBe(true);
    if (!declaration.startsWith("export")) {
      expect(result.findings).toContainEqual(
        expect.objectContaining({ kind: "unbound-discrete", path: "src/factory.ts" }),
      );
    }
  }
});

it("does not export overwritten members from an otherwise constant factory container", () => {
  const result = scanRegistryFixtures([
    {
      path: "src/a.ts",
      text: `export function make() { const button = createButton("Run");
      adaRoot.bind(options, button); return {button}; }`,
    },
    {
      path: "src/b.ts",
      text: `import {make} from "./a.ts";
      export function wrap() { const controls = make(); controls.button = rawButton; return controls; }`,
    },
    {
      path: "src/use.ts",
      text: `import {wrap} from "./b.ts";
      const controls = wrap(); controls.button.dataset.action = "run";`,
    },
  ]);
  expect(result.factoryAssociations.some(({ exportName }) => exportName === "wrap")).toBe(false);
  expect(result.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/use.ts" }),
  );
});

it.each([
  "let binding = adaRoot.bind(options, button); binding = rawBinding;",
  "const binding = adaRoot.bind(options, button); binding.activate = rawAction;",
  "const binding = adaRoot.bind(options, button); binding.dispose();",
])("keeps mutated or disposed keyboard entry proof open: %s", (binding) => {
  expect(
    scanWithRegistry(
      "src/keyboard.ts",
      `
    const button = createButton("Run"); ${binding}
    button.addEventListener("keydown", () => binding.activate());
  `,
    ).some(({ kind }) => kind === "gesture-review"),
  ).toBe(true);
});

it.each(["++count", "--count"])(
  "does not hide outer prefix mutation in focus-only keyboard classification: %s",
  (mutation) => {
    expect(
      scanWithRegistry(
        "src/keyboard.ts",
        `
    import {focusTarget} from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
    let count = 0;
    node.addEventListener("keydown", event => { ${mutation}; event.preventDefault(); focusTarget(button); });
  `,
      )[0]?.kind,
    ).toBe("gesture-review");
  },
);

it("follows constant aliases when a binding method or returned member is overwritten", () => {
  const keyboard = scanWithRegistry(
    "src/alias.ts",
    `
    const button = createButton("Run"); const binding = adaRoot.bind(options, button);
    const alias = binding; alias.activate = rawAction;
    button.addEventListener("keydown", () => binding.activate());
  `,
  );
  expect(keyboard.some(({ kind }) => kind === "gesture-review")).toBe(true);
  const member = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make() { const button = createButton("Run");
      adaRoot.bind(options, button); return {button}; }`,
    },
    {
      path: "src/use.ts",
      text: `import {make} from "./factory.ts";
      const controls = make(); const alias = controls; alias["button"] = rawButton;
      controls.button.dataset.action = "run";`,
    },
  ]);
  expect(member.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/use.ts" }),
  );
});

it("invalidates eager local disposer calls but preserves a returned deferred disposal lifecycle", () => {
  const stopped = scanWithRegistry(
    "src/dispose.ts",
    `
    const button = createButton("Run"); const action = adaRoot.bind(options, button);
    const stop = () => action.dispose(); stop(); button.dataset.action = "run";
  `,
  );
  expect(stopped).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action = "run"' }),
  );
  const deferred = scanWithRegistry(
    "src/deferred.ts",
    `
    const button = createButton("Run"); const action = adaRoot.bind(options, button);
    button.dataset.action = "run"; const controls = {dispose: () => action.dispose()};
  `,
  );
  expect(deferred).toEqual([]);
});

it("does not prove a keyboard entry that escaped to an unknown mutator", () => {
  expect(
    scanWithRegistry(
      "src/escape.ts",
      `
    const button = createButton("Run"); const binding = adaRoot.bind(options, button);
    mutate(binding); button.addEventListener("keydown", () => binding.activate());
  `,
    ).some(({ kind }) => kind === "gesture-review"),
  ).toBe(true);
});

it("does not borrow a mutable factory container through a constant member snapshot", () => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make(){const button = createButton("Run");
      adaRoot.bind(options, button);return {button};}`,
    },
    {
      path: "src/use.ts",
      text: `import {make} from "./factory.ts";
      let controls = make(); const button = controls.button;
      button.dataset.action = "run";`,
    },
  ]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/use.ts" }),
  );
});

it("invalidates extracted disposers and entries escaped through containers", () => {
  const disposed = scanWithRegistry(
    "src/dispose.ts",
    `
    const button = createButton("Run");const action = adaRoot.bind(options, button);
    const stop = action.dispose;stop();button.dataset.action = "run";
  `,
  );
  expect(disposed).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action = "run"' }),
  );
  const escaped = scanWithRegistry(
    "src/escape.ts",
    `
    const button = createButton("Run");const binding = adaRoot.bind(options, button);
    mutate({entry: binding}); button.addEventListener("keydown", () => binding.activate());
  `,
  );
  expect(escaped.some(({ kind }) => kind === "gesture-review")).toBe(true);
});

it("resolves function-scoped var shadowing instead of borrowing a top-level factory", () => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `${registeredFactory.text}
    function use(flag) { if (flag) { var make = rawFactory; }
      const button = make(); button.dataset.action = "run"; }
  `,
    },
  ]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", path: "src/factory.ts" }),
  );
});

it.each([
  "(() => action.dispose())();",
  "invokeUnknown(() => action.dispose());",
  "const stop = action.dispose; invokeUnknown({stop});",
])("keeps possibly eager disposal paths open: %s", (cleanup) => {
  expect(
    scanWithRegistry(
      "src/eager.ts",
      `
    const button = createButton("Run");const action = adaRoot.bind(options, button);
    ${cleanup} button.dataset.action = "run";
  `,
    ),
  ).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action = "run"' }),
  );
});

it("preserves a structurally proven WeakMap disposal store without treating it as eager execution", () => {
  expect(
    scanWithRegistry(
      "src/store.ts",
      `
    const disposers = new WeakMap(); const button = createButton("Run");
    const action = adaRoot.bind(options, button);
    disposers.set(button, () => action.dispose()); button.dataset.action = "run";
  `,
    ),
  ).toEqual([]);
});

it("does not assume a shadowed WeakMap class stores callbacks without invoking them", () => {
  expect(
    scanWithRegistry(
      "src/shadow-store.ts",
      `
    class WeakMap { set(key, callback) { callback(); } }
    const disposers = new WeakMap(); const button = createButton("Run");
    const action = adaRoot.bind(options, button);
    disposers.set(button, () => action.dispose()); button.dataset.action = "run";
  `,
    ),
  ).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action = "run"' }),
  );
});

it.each([false, true])(
  "uses canonical lifetime proof for returned aliases after extracted disposal (dispose=%s)",
  (dispose) => {
    const result = scanRegistryFixtures([
      {
        path: "src/factory.ts",
        text: `export function make(rawButton: HTMLElement) {
      const button = rawButton; const action = adaRoot.bind(options, button);
      ${dispose ? "const stop = action.dispose; stop();" : ""}
      return button;
    }`,
      },
      {
        path: "src/consumer.ts",
        text: `import {make} from "./factory.ts";
      const rawButton = document.createElement("button"); const button = make(rawButton);
      button.dataset.action = "run";`,
      },
    ]);
    const returnedProof = result.factoryAssociations.find(
      ({ exportName }) => exportName === "make",
    );
    expect(returnedProof?.members ?? []).toEqual(dispose ? [] : [""]);
    const returnedUse = result.findings.filter(
      ({ path, source }) =>
        path === "src/consumer.ts" && source === 'button.dataset.action = "run"',
    );
    expect(returnedUse.map(({ kind }) => kind)).toEqual(dispose ? ["unbound-discrete"] : []);
    // Argument-construction association is separate from the returned-node proof.
    expect(result.findings).toContainEqual(
      expect.objectContaining({
        kind: "unbound-discrete",
        path: "src/consumer.ts",
        source: 'document.createElement("button")',
      }),
    );
  },
);

it.each([false, true])(
  "checks rewritten object-literal return members against canonical identity proof (overwrite=%s)",
  (overwrite) => {
    const consumerSetup = overwrite
      ? 'const rawButton = document.createElement("button");const controls = wrap(rawButton);'
      : "const controls = wrap();";
    const result = scanRegistryFixtures([
      {
        path: "src/a.ts",
        text: `export function make(){const button = createButton("Run");
      adaRoot.bind(options, button); return {button};}`,
      },
      {
        path: "src/b.ts",
        text: `import {make} from "./a.ts";
      export function wrap(rawButton?: HTMLElement){const controls = make();
        ${overwrite ? "controls.button = rawButton;" : ""}
        return {button: controls.button};
      }`,
      },
      {
        path: "src/consumer.ts",
        text: `import {wrap} from "./b.ts";
      ${consumerSetup}
      controls.button.dataset.action = "run";`,
      },
    ]);
    const wrap = result.factoryAssociations.find(({ exportName }) => exportName === "wrap");
    expect(wrap?.members ?? []).toEqual(overwrite ? [] : ["button"]);
    const returnedUse = result.findings.filter(
      ({ path, source }) =>
        path === "src/consumer.ts" && source === 'controls.button.dataset.action = "run"',
    );
    expect(returnedUse.map(({ kind }) => kind)).toEqual(overwrite ? ["unbound-discrete"] : []);
    if (overwrite) {
      expect(result.findings).toContainEqual(
        expect.objectContaining({
          kind: "unbound-discrete",
          path: "src/consumer.ts",
          source: 'document.createElement("button")',
        }),
      );
    } else {
      expect(result.findings).toEqual([]);
    }
  },
);

it.each([
  ["{button, ...{button: rawButton}}", false],
  ["{button, button: rawButton}", false],
  ["{button, [key]: rawButton}", false],
  ["{button, get button(){return rawButton;}}", false],
  ["{button}", true],
  ["{button: rawButton, button}", true],
] as const)("uses final object-return property semantics for %s", (object, bound) => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make(rawButton:HTMLElement,key:string){
      const button=createButton("Bound");adaRoot.bind(options,button);return ${object};
    }`,
    },
    {
      path: "src/consumer.ts",
      text: `import {make} from "./factory.ts";
      const rawButton=document.createElement("button");const controls=make(rawButton,"button");
      controls.button.dataset.action="run";`,
    },
  ]);
  expect(
    result.factoryAssociations.find(({ exportName }) => exportName === "make")?.members ?? [],
  ).toEqual(bound ? ["button"] : []);
  const returnedUse = result.findings.filter(
    ({ path, source }) =>
      path === "src/consumer.ts" && source === 'controls.button.dataset.action="run"',
  );
  expect(returnedUse.map(({ kind }) => kind)).toEqual(bound ? [] : ["unbound-discrete"]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      path: "src/consumer.ts",
      source: 'document.createElement("button")',
    }),
  );
});

it.each([
  ["export function make():any { BODY }", true],
  ["export function* make():any { BODY }", false],
  ["export async function make():any { BODY }", false],
  ["export const make = async ():Promise<any> => { BODY };", false],
] as const)(
  "does not confuse factory runtime kind with an action element: %s",
  (declaration, modeled) => {
    const result = scanRegistryFixtures([
      {
        path: "src/factory.ts",
        text: declaration.replace(
          "BODY",
          `
      const button = createButton("Run");adaRoot.bind(options,button);return button;
    `,
        ),
      },
      {
        path: "src/consumer.ts",
        text: `import {make} from "./factory.ts";
      const button = make();button.dataset.action="run";`,
      },
    ]);
    expect(
      result.factoryAssociations.find(({ exportName }) => exportName === "make")?.members ?? [],
    ).toEqual(modeled ? [""] : []);
    const returnedUse = result.findings.filter(
      ({ path, source }) => path === "src/consumer.ts" && source === 'button.dataset.action="run"',
    );
    expect(returnedUse.map(({ kind }) => kind)).toEqual(modeled ? [] : ["unbound-discrete"]);
  },
);

it.each([
  ["function register(element){adaRoot.bind(options,element);}", true],
  ["async function register(element){await tick();adaRoot.bind(options,element);}", false],
  ["function* register(element){adaRoot.bind(options,element);}", false],
  ["const register=async(element)=>{await tick();adaRoot.bind(options,element);};", false],
  ["const register=(element)=>adaRoot.bind(options,element);", true],
] as const)(
  "requires synchronous registration wrapper runtime kind: %s",
  (declaration, synchronous) => {
    const result = scanWithRegistry(
      "src/wrapper.ts",
      `${declaration}
    const button=createButton("Run");register(button);button.dataset.action="run";
  `,
    );
    const returnedUse = result.filter(({ source }) => source === 'button.dataset.action="run"');
    expect(returnedUse.map(({ kind }) => kind)).toEqual(synchronous ? [] : ["unbound-discrete"]);
    if (synchronous) {
      expect(result).toEqual([]);
    }
  },
);

it.each([
  "function register(element){if(enabled)adaRoot.bind(options,element);}",
  "function register(element){if(!ready)return;adaRoot.bind(options,element);}",
  "function register(element){const methods={later(){adaRoot.bind(options,element);}};}",
])("does not infer a guaranteed wrapper invocation from a conditional body: %s", (declaration) => {
  expect(
    scanWithRegistry(
      "src/wrapper.ts",
      `${declaration}
    const button=createButton("Run");register(button);button.dataset.action="run";
  `,
    ),
  ).toContainEqual(
    expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action="run"' }),
  );
});

it.each(
  (
    [
      ["if(enabled)CALL;", false],
      ["function never(){CALL;}", false],
      ["later(()=>{CALL;});", false],
      ["for(const item of items){CALL;}", false],
      ["enabled&&CALL;", false],
      ["CALL;", true],
    ] as const
  ).flatMap(([invocation, proven]) =>
    ["register(button)", "adaRoot.bind(options,button)"].map(
      (call) => [invocation, proven, call] as const,
    ),
  ),
)("requires same-phase invocation dominance: %s %s %s", (invocation, proven, call) => {
  const result = scanWithRegistry(
    "src/caller.ts",
    `
    function register(element){adaRoot.bind(options,element);}
    const button=createButton("Run");${invocation.replace("CALL", call)}
    button.dataset.action="run";
  `,
  );
  expect(
    result.filter(({ source }) => source === 'button.dataset.action="run"').map(({ kind }) => kind),
  ).toEqual(proven ? [] : ["unbound-discrete"]);
});
it.each(["register(button)", "adaRoot.bind(options,button)"])(
  "does not use a later registration to prove an earlier action use: %s",
  (call) => {
    const result = scanWithRegistry(
      "src/order.ts",
      `
      function register(element){adaRoot.bind(options,element);}
      const button=createButton("Run");button.dataset.action="run";${call};
    `,
    );
    expect(result).toContainEqual(
      expect.objectContaining({ kind: "unbound-discrete", source: 'button.dataset.action="run"' }),
    );
  },
);
it("retains local unconditional synchronous registration within an invoked owner", () => {
  expect(
    scanWithRegistry(
      "src/local.ts",
      `
    function register(element){adaRoot.bind(options,element);}
    function assemble(){const button=createButton("Run");register(button);button.dataset.action="run";}
    assemble();
  `,
    ),
  ).toEqual([]);
});

it.each([
  ["if(enabled)CALL;", false],
  ["function never(){CALL;}", true],
  ["later(()=>{CALL;});", true],
  ["CALL;", true],
] as const)(
  "applies invocation dominance to imported factory results: %s",
  (invocation, proven) => {
    const result = scanRegistryFixtures([
      {
        path: "src/factory.ts",
        text: `export function make(){
      const button=createButton("Run");adaRoot.bind(options,button);return button;
    }`,
      },
      {
        path: "src/consumer.ts",
        text: `import {make} from "./factory.ts";
      ${invocation.replace("CALL", 'const button=make();button.dataset.action="run"')}
    `,
      },
    ]);
    expect(
      result.findings
        .filter(
          ({ path, source }) =>
            path === "src/consumer.ts" && source === 'button.dataset.action="run"',
        )
        .map(({ kind }) => kind),
    ).toEqual(proven ? [] : ["unbound-discrete"]);
  },
);
it.each([
  "if(enabled)adaRoot.bind(options,button);",
  "function never(){adaRoot.bind(options,button);}",
  "later(()=>adaRoot.bind(options,button));",
])("does not export a factory result with unexecuted registration: %s", (registration) => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make(){
      const button=createButton("Run");${registration}return button;
    }`,
    },
    {
      path: "src/consumer.ts",
      text: `import {make} from "./factory.ts";
      const button=make();button.dataset.action="run";`,
    },
  ]);
  expect(result.factoryAssociations).toEqual([]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      path: "src/consumer.ts",
      source: 'button.dataset.action="run"',
    }),
  );
});

it("does not transfer imported factory proof across execution owners", () => {
  const result = scanRegistryFixtures([
    {
      path: "src/factory.ts",
      text: `export function make(){
      const button=createButton("Run");adaRoot.bind(options,button);return button;
    }`,
    },
    {
      path: "src/consumer.ts",
      text: `import {make} from "./factory.ts";
      const button=make();function later(){button.dataset.action="run";}`,
    },
  ]);
  expect(result.findings).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      path: "src/consumer.ts",
      source: 'button.dataset.action="run"',
    }),
  );
});

it.each([
  ["opaque argument", "expose(button);", "", true],
  ["asserted opaque argument", "expose(button);", "", true],
  ["container escape", "expose({ button });", "", true],
  ["exceptional publication", "try { prepare(); } finally { expose(button); }", "", true],
  ["hoisted publication", "publish();", "function publish() { expose(button); }", true],
  ["unbound audit", "", "", true],
  ["conditional registration", "", "", true],
  ["deferred registration", "", "", true],
  ["shadowed registration", "const adaRoot = fake;", "", true],
  ["post-disposal publication", "", "action.dispose(); root.append(button);", true],
  [
    "post-disposal through a stored handle",
    "",
    "const saved = { action }; saved.action.dispose(); root.append(button);",
    true,
  ],
  ["different receiver", "{ const button = other; expose(button); }", "", false],
  ["ordinary staging", 'button.type = "button"; button.dataset.action = "run";', "", false],
] as const)(
  "requires a live registration before constructor publication (%s)",
  (name, before, after, open) => {
    const target = name === "asserted opaque argument" ? "(button as HTMLElement)!" : "button";
    const direct = `const action = adaRoot.bind({click: {run: () => act(button)}}, ${target});`;
    const registration =
      name === "unbound audit"
        ? "adaRoot.assertBound(button);"
        : name === "conditional registration"
          ? "if (enabled) adaRoot.bind(options, button);"
          : name === "deferred registration"
            ? "later(() => adaRoot.bind(options, button));"
            : direct;
    const path = "src/ui/owner.ts";
    const result = scanRegistryFixtures([
      {
        path,
        text: `export function make(root) {
        const button = document.createElement("button");
        ${before}
        ${registration}
        ${after}
        return button;
      }`,
      },
      {
        path: "src/consumer.ts",
        text: `import {make} from "./ui/owner.ts";
        const control = make(root);
        control.dataset.action = "use";`,
      },
    ]);
    const construction = result.findings.find(
      (finding) => finding.path === path && finding.source === 'document.createElement("button")',
    );
    expect(construction?.kind).toBe(open ? "unbound-discrete" : undefined);
    expect(result.factoryAssociations.flatMap(({ members }) => members)).toEqual(open ? [] : [""]);
    expect(result.findings.some((finding) => finding.path === "src/consumer.ts")).toBe(open);
  },
);

it.each([
  ["", "return adaRoot.bind(options, control);", false],
  ["expose(control);", "return adaRoot.bind(options, control);", true],
  ["", "const action = adaRoot.bind(options, control); action.dispose();", true],
] as const)("requires a live, unpublished wrapper argument (%s %s)", (before, body, open) => {
  const result = scanWithRegistry(
    "src/wrapper.ts",
    `
    function register(control) { ${before} ${body} }
    const button = document.createElement("button");
    register(button);
    root.append(button);
    `,
  );
  expect(result.map(({ kind }) => kind)).toEqual(open ? ["unbound-discrete"] : []);
});
const conversationPath = "src/ui/conversation/conversation.ts";
const conversationScannerSources = [
  ...canonicalBindings,
  realSource(conversationPath),
  realSource("src/ui/modalClose.ts"),
];

it("proves the live conversation box and Skip metadata through their root factories", () => {
  const { findings } = scanDiscreteActionProject(conversationScannerSources);
  expect(findings.filter(({ path }) => path === conversationPath)).toEqual([
    expect.objectContaining({
      classification: "suppressor",
      kind: "non-action",
      source: 'root.addEventListener("click", stopClick)',
    }),
  ]);
});

it.each([
  [
    "a second activation",
    "const stopClick = (event: Event) => event.stopPropagation();",
    "const stopClick = (event: Event) => {\n    event.stopPropagation();\n    onDismiss();\n  };",
    "raw-discrete",
    'root.addEventListener("click", stopClick)',
  ],
  [
    "a substituted box",
    "const root = kit.element;",
    'const root = document.createElement("button");',
    "unbound-discrete",
    'root.dataset.action = "conversation"',
  ],
  [
    "a lookalike root",
    "const kit = adaActions(host).button({",
    "const kit = host.button({",
    "unbound-discrete",
    'root.dataset.action = "conversation"',
  ],
] as const)("keeps Conversation open for %s", (_case, original, replacement, kind, site) => {
  const mutated = conversationScannerSources.map((entry) =>
    entry.path === conversationPath
      ? { ...entry, text: entry.text.replace(original, replacement) }
      : entry,
  );
  expect(mutated.find(({ path }) => path === conversationPath)?.text).not.toBe(
    conversationScannerSources.find(({ path }) => path === conversationPath)?.text,
  );
  expect(scanDiscreteActionProject(mutated).findings).toContainEqual(
    expect.objectContaining({ kind, path: conversationPath, source: site }),
  );
});

function capturedControl(before = "", call = "let action = register();", after = "") {
  return `
    function create(onDismiss) {
      const root = document.createElement("button");
      root.type = "button";
      root.dataset.action = "dismiss";
      root.setAttribute("aria-live", "polite");
      const label = document.createElement("span");
      label.className = "caption";
      root.append(label);
      let lineKey = null;
      const register = () => {
        const generation = lineKey;
        return adaRoot.bind({
          click: { run: onDismiss }, current: () => generation === lineKey,
        }, root);
      };
      ${before}
      ${call}
      ${after}
      try { document.body.append(root); }
      catch (error) { action.dispose(); root.remove(); throw error; }
      return {
        refresh() { action.dispose(); action = register(); },
        dispose() { action.dispose(); root.remove(); },
      };
    }
  `;
}

it("accepts a synchronous captured registration before native subtree publication", () => {
  expect(scanWithRegistry("src/capture.ts", capturedControl())).toEqual([]);
});

it.each([
  ["root publication", capturedControl("document.body.append(root);")],
  ["subtree publication", capturedControl("publish(label);")],
  ["conditional registration", capturedControl("", "let action = ready && register();")],
  [
    "deferred registration",
    capturedControl("", "let action; queueMicrotask(() => { action = register(); });"),
  ],
  ["async closure", capturedControl().replace("register = ()", "register = async ()")],
  ["eager replacement", capturedControl("", undefined, "action = foreign;")],
  ["eager disposal", capturedControl("", undefined, "action.dispose();")],
  [
    "recovering disposal",
    capturedControl("", undefined, "try { mount(); } catch { action.dispose(); }"),
  ],
  ["registration called twice", capturedControl("", undefined, "register();")],
  ["shorthand escape of the lifetime", capturedControl("", undefined, "mutate({action});")],
  [
    "callback passed before publish",
    capturedControl("", undefined, "mount({ close() { action.dispose(); } });"),
  ],
] as const)("keeps construction findings for captured registration with %s", (_name, source) => {
  expect(scanWithRegistry("src/capture.ts", source)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: "unbound-discrete",
        source: 'document.createElement("button")',
      }),
      expect.objectContaining({
        kind: "unbound-discrete",
        source: 'root.dataset.action = "dismiss"',
      }),
    ]),
  );
});

it("still catches a second click owner on a proven captured control", () => {
  expect(
    scanWithRegistry(
      "src/capture.ts",
      capturedControl("", undefined, 'root.addEventListener("click", onDismiss);'),
    ),
  ).toContainEqual(expect.objectContaining({ kind: "raw-discrete" }));
});

const certifiedMember = {
  path: "src/factory.ts",
  text: `export function make() {
    const element = document.createElement("button");
    const binding = adaRoot.bind({ click: { run: () => act() } }, element);
    return { element, dispose() { binding.dispose(); } };
  }`,
};

function memberUse(before = "", after = "") {
  return `
    import {make} from "./factory.ts";
    function build() {
      const made = make();
      const alias = made.element;
      ${before}
      alias.dataset.action = "skip";
      ${after}
      try { mount(alias); } catch (error) { made.dispose(); throw error; }
    }`;
}

it("certifies a const element alias when its factory is disposed only on a rethrow path", () => {
  expect(
    scanRegistryFixtures([certifiedMember, { path: "src/use.ts", text: memberUse() }]).findings,
  ).toEqual([]);
});

it.each([
  ["element replacement", memberUse("made.element = other;")],
  ["direct disposal", memberUse("made.dispose();")],
  ["callback escape", memberUse("mount({ close() { made.dispose(); } });")],
  ["deferred disposal invoked eagerly", memberUse("const stop = () => made.dispose(); stop();")],
  ["continuing catch", memberUse("try { prep(); } catch (error) { made.dispose(); }")],
  [
    "nested caught rethrow",
    memberUse("try { try { prep(); } catch (error) { made.dispose(); throw error; } } catch {}"),
  ],
  [
    "publication after catch disposal",
    memberUse().replace(
      "made.dispose(); throw error;",
      "made.dispose(); mount(alias); throw error;",
    ),
  ],
] as const)("keeps member metadata open with %s", (_name, text) => {
  expect(
    scanRegistryFixtures([certifiedMember, { path: "src/use.ts", text }]).findings,
  ).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      path: "src/use.ts",
      source: 'alias.dataset.action = "skip"',
    }),
  );
});

const weaponsPath = "src/ui/weapons.ts";
const weaponsSource = realSource(weaponsPath).text;
const weaponFindings = (text: string) =>
  scanDiscreteActionProject([...canonicalBindings, { path: weaponsPath, text }])
    .findings.filter(({ path }) => path === weaponsPath)
    .map(({ kind, source }) => ({ kind, source }));

it("keeps only the weapon discs' reviewed and suppressing listeners in the local census", () => {
  expect(weaponFindings(weaponsSource)).toEqual([
    { kind: "non-action", source: 'root.addEventListener("click", stopWeaponClick)' },
    { kind: "non-action", source: 'button.addEventListener("pointerdown", stopPointerDown)' },
    { kind: "gesture-review", source: 'button.addEventListener("keydown", cancelOnKeyDown)' },
  ]);
});

it("reports a weapon disc built from a Kit constructor instead of the root factory", () => {
  const changed = weaponsSource
    .replace("const kit = actions.hudDisc({", "const kit = createHudDisc(document, {")
    .replace(
      "import { createActionGroup }",
      'import { createHudDisc } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";\nimport { createActionGroup }',
    );
  expect(changed).not.toBe(weaponsSource);
  expect(weaponFindings(changed)).toContainEqual(
    expect.objectContaining({
      kind: "unbound-discrete",
      source: expect.stringContaining("createHudDisc(document,"),
    }),
  );
});
