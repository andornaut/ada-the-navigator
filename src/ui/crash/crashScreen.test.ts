import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Attach = (action: { readonly element: HTMLElement }) => () => void;
const host = vi.hoisted(() => ({
  attach: undefined as Attach | undefined,
  bound: [] as unknown[],
  duringBind: undefined as (() => void) | undefined,
  newRoot: vi.fn(() => ({
    assertBound: vi.fn(),
    bindHoldAction: (action: unknown) => {
      host.bound.push(action);
      host.duringBind?.();
      return host.unbind;
    },
    cancel: vi.fn(),
    dispose: vi.fn(),
  })),
  register: vi.fn(),
  stop: undefined as (() => void) | undefined,
  unbind: vi.fn(),
}));
vi.mock("@andornaut/game-kit/runtime/web/crash/dom/crashScreen", () => ({
  installCrashScreen({ bindHoldAction }: { readonly bindHoldAction: Attach }) {
    host.attach = bindHoldAction;
    return {
      stopGameOnCrash(stop: () => void) {
        host.register();
        host.stop = stop;
      },
    };
  },
}));
vi.mock("../actions/index.ts", () => ({ createAdaActionRoot: host.newRoot }));
function pageWindow() {
  const window = Object.assign(new EventTarget(), { location: { search: "" } });
  const document = Object.assign(new EventTarget(), { defaultView: window });
  return Object.assign(window, { document });
}
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  host.bound = [];
  host.duringBind = undefined;
  vi.stubGlobal("window", pageWindow());
});
afterEach(() => vi.unstubAllGlobals());

it("runs the main save fence before loading cleanup through one Kit crash registration", async () => {
  const { CRASH_SCREEN } = await import("./crashScreen.ts");
  const calls: string[] = [];
  CRASH_SCREEN.stopGameOnCrash(() => calls.push("loading"));
  CRASH_SCREEN.stopGameOnCrash(() => calls.push("save-fence"));
  host.stop!();
  expect(calls).toEqual(["save-fence", "loading"]);
  expect(host.register).toHaveBeenCalledOnce();
});

it("still releases loading resources when another page-owned crash cleanup throws", async () => {
  const { CRASH_SCREEN } = await import("./crashScreen.ts");
  const loading = vi.fn();
  CRASH_SCREEN.stopGameOnCrash(loading);
  CRASH_SCREEN.stopGameOnCrash(() => {
    throw new Error("main cleanup failed");
  });
  expect(() => host.stop!()).toThrow(AggregateError);
  expect(loading).toHaveBeenCalledOnce();
});

it("releases a binding retired during construction and audits only the next live instance", async () => {
  const page = pageWindow();
  vi.stubGlobal("window", page);
  await import("./crashScreen.ts");

  const body = {};
  const dialog = {
    getAttribute: () => "alertdialog",
    parentElement: body,
    querySelector: () => null,
    querySelectorAll: () => [element],
  };
  const element = {
    closest: () => null,
    matches: () => false,
    ownerDocument: { body },
    parentElement: dialog,
  } as unknown as HTMLElement;
  host.duringBind = () => {
    page.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: false }));
  };

  host.attach!({ element })();
  const retired = host.newRoot.mock.results[0]!.value;
  expect(retired.cancel).toHaveBeenCalledOnce();
  expect(retired.dispose).toHaveBeenCalledOnce();
  expect(host.unbind).toHaveBeenCalledOnce();
  expect(retired.assertBound).not.toHaveBeenCalled();

  host.duringBind = undefined;
  host.attach!({ element })();
  expect(host.newRoot).toHaveBeenCalledTimes(2);
  expect(retired.assertBound).not.toHaveBeenCalled();
  expect(host.newRoot.mock.results[1]!.value.assertBound).toHaveBeenCalledOnce();
  expect(host.unbind).toHaveBeenCalledTimes(2);
});

it("passes each crash action's press feedback on to the action root", async () => {
  await import("./crashScreen.ts");
  const body = {};
  const dialog = {
    getAttribute: () => "alertdialog",
    parentElement: body,
    querySelector: () => null,
    querySelectorAll: () => [copy, reload],
  };
  const details = { open: true };
  const button = (inDetails: boolean) =>
    ({
      closest: () => (inDetails ? details : null),
      hidden: false,
      ownerDocument: { body },
      parentElement: dialog,
    }) as unknown as HTMLElement;
  const copy = button(true);
  const reload = button(false);
  const action = (element: HTMLElement) => ({
    activate: vi.fn(),
    available: () => true,
    beginPressFeedback: vi.fn(),
    element,
  });
  const copyAction = action(copy);
  const reloadAction = action(reload);

  host.attach!(copyAction);
  host.attach!(reloadAction);
  const [boundCopy, boundReload] = host.bound as (typeof copyAction)[];
  expect(boundCopy!.beginPressFeedback).toBe(copyAction.beginPressFeedback);
  expect(boundReload).toBe(reloadAction);
  details.open = false;
  expect(boundCopy!.available()).toBe(false);
});
