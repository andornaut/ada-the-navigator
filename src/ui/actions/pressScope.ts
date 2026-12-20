import {
  createModalInputGate,
  type ModalInputScope,
} from "@andornaut/game-kit/runtime/input/modalInput";
import { actionRootOf } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import type { PressGuard } from "@andornaut/game-kit/runtime/web/ui/dom/domPress";
import {
  MODAL_BACKDROP_CLASS,
  MODAL_FRAME_CLASS,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

export interface ViewDismissal {
  readonly backdrop: HTMLElement;
  readonly close: () => void;
}

interface View {
  readonly dialog: HTMLElement;
  readonly dismissal: ViewDismissal | undefined;
  readonly live: readonly HTMLElement[];
  // Where an outside press lands: the dismissal backdrop, and the Kit modal frame's own backdrop
  // over it when the dialog sits on one.
  readonly outside: readonly HTMLElement[];
  readonly pinned: boolean;
  readonly scope: ModalInputScope;
}

export interface PressViewOptions {
  /** The view stays on top, as its pinned card does on the modal layer (ModalOptions pinned). */
  readonly pinned?: boolean;
}

// The Kit modal frame (createModalFrame) lays its backdrop over the whole frame, under the card,
// so an outside press on a Kit card lands there rather than on the dismissal backdrop beneath.
function outsideTargets(dialog: HTMLElement, dismissal: ViewDismissal | undefined) {
  if (!dismissal) {
    return [];
  }
  const frame = dialog.closest<HTMLElement>(`.${MODAL_FRAME_CLASS}`);
  const kit =
    frame && dismissal.backdrop.contains(frame)
      ? frame.querySelector<HTMLElement>(`:scope > .${MODAL_BACKDROP_CLASS}`)
      : null;
  return kit ? [dismissal.backdrop, kit] : [dismissal.backdrop];
}

function createState(root: HTMLElement) {
  const gate = createModalInputGate();
  const views: View[] = [];
  const dismissals = new Map<HTMLElement, { readonly dispose: () => void; users: number }>();
  const listeners = new Set<() => void>();
  const active = () => views.at(-1)?.scope ?? gate;
  const guard: PressGuard = {
    gate: {
      accepts: () => root.isConnected && active().accepts(),
      capture() {
        const accepted = active().capture();
        return () => root.isConnected && accepted();
      },
    },
  };
  return { dismissals, gate, guard, listeners, views };
}
const roots = new WeakMap<HTMLElement, ReturnType<typeof createState>>();
const scopeOwners = new WeakMap<HTMLElement, HTMLElement>();
function state(root: HTMLElement) {
  let value = roots.get(root);
  if (!value) {
    value = createState(root);
    roots.set(root, value);
  }
  return value;
}
function owner(root: HTMLElement): HTMLElement {
  for (let parent: HTMLElement | null = root; parent; parent = parent.parentElement) {
    const shared = scopeOwners.get(parent);
    if (shared) {
      return shared;
    }
    if (roots.has(parent)) {
      return parent;
    }
  }
  return root;
}

function notify(shared: ReturnType<typeof createState>): void {
  for (const listener of [...shared.listeners]) {
    if (shared.listeners.has(listener)) {
      listener();
    }
  }
}

/** Reports actual modal and capture revisions synchronously to the owning input binding. */
export function subscribePressScope(listener: () => void, root: HTMLElement): () => void {
  const shared = state(owner(root));
  shared.listeners.add(listener);
  return () => shared.listeners.delete(listener);
}

/** Register the parent UI root first; a detached child declares its intended parent. */
export function rootPressGuard(root: HTMLElement, scopeParent?: HTMLElement): PressGuard {
  if (scopeParent) {
    const shared = owner(scopeParent);
    if (roots.has(shared)) {
      scopeOwners.set(root, shared);
    }
  }
  const owned = owner(root);
  const shared = state(owned).guard;
  if (owned === root) {
    return shared;
  }
  return {
    gate: {
      accepts: () => root.isConnected && shared.gate.accepts(),
      capture() {
        const captured = shared.gate.capture();
        return () => root.isConnected && captured();
      },
    },
  };
}

export function currentView(root: HTMLElement): HTMLElement {
  return state(owner(root)).views.at(-1)?.dialog ?? root;
}

/** Includes the published modal layer's explicit live controls outside its dialog. */
export function inCurrentView(root: HTMLElement, element: HTMLElement): boolean {
  const view = state(owner(root)).views.at(-1);
  return view
    ? view.outside.includes(element) ||
        [view.dialog, ...view.live].some((part) => part.contains(element))
    : root.contains(element);
}

/**
 * Registers top-only dismissal metadata; the published layer retains focus and navigation. A view
 * opened while a pinned view is entered goes directly beneath the lowest pinned one, as the gate
 * places its scope.
 */
export function enterPressView(
  root: HTMLElement,
  dialog: HTMLElement,
  live: readonly HTMLElement[] = [],
  dismissal?: ViewDismissal,
  options: PressViewOptions = {},
): () => void {
  const shared = state(owner(root));
  const outside = outsideTargets(dialog, dismissal);
  const pinned = options.pinned === true;
  const view: View = {
    dialog,
    dismissal,
    live,
    outside,
    pinned,
    scope: shared.gate.open({ pinned }),
  };
  const lowestPin = pinned ? -1 : shared.views.findIndex((other) => other.pinned);
  shared.views.splice(lowestPin < 0 ? shared.views.length : lowestPin, 0, view);
  notify(shared);
  for (const target of outside) {
    let metadata = shared.dismissals.get(target);
    if (!metadata) {
      const current = () =>
        root.isConnected && (shared.views.at(-1)?.outside.includes(target) ?? false);
      // The root's pointer-release dispatcher owns both tap and hold activation.
      const dispose = actionRootOf(target)?.bind(
        {
          activate: () => shared.views.at(-1)?.dismissal?.close(),
          available: current,
          click: "element",
          hitTarget: "self",
        },
        target,
      );
      metadata = { dispose: dispose ?? (() => {}), users: 0 };
      shared.dismissals.set(target, metadata);
    }
    metadata.users++;
  }
  return () => {
    const index = shared.views.indexOf(view);
    if (index >= 0) {
      for (const target of outside) {
        const metadata = shared.dismissals.get(target);
        if (metadata && --metadata.users === 0) {
          metadata.dispose();
          shared.dismissals.delete(target);
        }
      }
      shared.views.splice(index, 1);
      view.scope.close();
      notify(shared);
    }
  };
}

/** Cancel in-flight UI captures when an owned control group is disabled or keyboard-owned. */
export function invalidatePressScope(root: HTMLElement): void {
  const shared = state(owner(root));
  const interruption = shared.gate.open();
  interruption.close();
  notify(shared);
}

/** Consume touch compatibility events when the gesture crossed a shared modal scope. */
export function guardTouchRelease(root: HTMLElement): () => void {
  if (owner(root) !== root) {
    return () => {};
  }
  const scope = rootPressGuard(root);
  const document = root.ownerDocument;
  const view = document.defaultView!;
  let press: { pointerId: number; accepted: () => boolean } | undefined;
  let touch: { identifier: number; accepted: () => boolean } | undefined;
  let release: { accepted: () => boolean; pointerId: number; x: number; y: number } | undefined;
  const clear = () => {
    press = undefined;
    touch = undefined;
    release = undefined;
  };
  const down = (event: PointerEvent) => {
    clear();
    if (
      event.pointerType === "touch" &&
      event.isPrimary &&
      event.target instanceof view.Node &&
      root.contains(event.target)
    ) {
      press = { accepted: scope.gate.capture(), pointerId: event.pointerId };
    }
  };
  const up = (event: PointerEvent) => {
    if (press?.pointerId === event.pointerId) {
      release = {
        accepted: press.accepted,
        pointerId: event.pointerId,
        x: Math.round(event.clientX),
        y: Math.round(event.clientY),
      };
      press = undefined;
    }
  };
  const touchStart = (event: TouchEvent) => {
    if (
      event.touches?.length === 1 &&
      event.target instanceof view.Node &&
      root.contains(event.target)
    ) {
      touch = {
        accepted: press?.accepted ?? scope.gate.capture(),
        identifier: event.touches[0]!.identifier,
      };
    }
  };
  const touchEnd = (event: TouchEvent) => {
    if (
      touch &&
      Array.from(event.changedTouches).some(({ identifier }) => identifier === touch?.identifier)
    ) {
      if (!touch.accepted()) {
        // The release already answered the old modal. Prevent compatibility mouse events from
        // being synthesized on the newly exposed view, before they can move focus or activate it.
        event.preventDefault();
      }
      touch = undefined;
    }
  };
  const compatibility = (
    event: MouseEvent & { readonly sourceCapabilities?: { readonly firesTouchEvents: boolean } },
  ) => {
    if (
      release &&
      event.isTrusted &&
      (event.sourceCapabilities?.firesTouchEvents === true ||
        ("pointerType" in event &&
          event.pointerType === "touch" &&
          "pointerId" in event &&
          event.pointerId === release.pointerId)) &&
      event.button === 0 &&
      Math.round(event.clientX) === release.x &&
      Math.round(event.clientY) === release.y
    ) {
      // A compatibility event can be retargeted outside the originating action root.
      if (!release.accepted()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      if (event.type === "click") {
        release = undefined;
      }
    }
  };
  document.addEventListener("pointerdown", down, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener("pointercancel", clear, true);
  document.addEventListener("touchstart", touchStart, true);
  document.addEventListener("touchend", touchEnd, { capture: true, passive: false });
  document.addEventListener("touchcancel", clear, true);
  document.addEventListener("visibilitychange", clear);
  document.addEventListener("mousedown", compatibility, true);
  document.addEventListener("click", compatibility, true);
  view.addEventListener("blur", clear);
  return () => {
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("pointerup", up, true);
    document.removeEventListener("pointercancel", clear, true);
    document.removeEventListener("touchstart", touchStart, true);
    document.removeEventListener("touchend", touchEnd, true);
    document.removeEventListener("touchcancel", clear, true);
    document.removeEventListener("visibilitychange", clear);
    document.removeEventListener("mousedown", compatibility, true);
    document.removeEventListener("click", compatibility, true);
    view.removeEventListener("blur", clear);
  };
}
