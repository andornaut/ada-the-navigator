/**
 * Follows the keys, buttons and touches held anywhere on the page. The returned function takes
 * those held now and tells, from then on, whether each has been let go.
 */
export function trackHeldInput(document: Document): () => () => boolean {
  const held = new Map<string, object>();
  const press = (id: string) => {
    if (!held.has(id)) {
      held.set(id, {});
    }
  };
  const key = ({ code, key }: KeyboardEvent) => `key:${code || key}`;
  const pointer = ({ pointerId }: PointerEvent) => `pointer:${pointerId}`;
  const clear = () => held.clear();
  const view = document.defaultView;
  if (view) {
    const capture = { capture: true, passive: true } as const;
    view.addEventListener("keydown", (event) => press(key(event)), capture);
    view.addEventListener("keyup", (event) => held.delete(key(event)), capture);
    view.addEventListener("pointerdown", (event) => press(pointer(event)), capture);
    view.addEventListener("pointerup", (event) => held.delete(pointer(event)), capture);
    view.addEventListener("pointercancel", (event) => held.delete(pointer(event)), capture);
    // Away from the page, releases go unseen.
    view.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
  }
  return () => {
    const before = [...held];
    return () => before.every(([id, token]) => held.get(id) !== token);
  };
}
