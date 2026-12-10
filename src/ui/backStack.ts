// What back does in the game, as in Chibi: it closes the innermost open card or defers the update
// offer; during flight with nothing open it pauses (opens Settings), and with Settings open it
// resumes by closing it. Cards join the stack as they are created, innermost last, and leave it
// with the function register returns. A pinned top card (pinnedBack closes it and says whether
// one showed) closes before any of them.
export interface BackLayer {
  back(): void;
  isOpen(): boolean;
}

export interface BackStack {
  // Whether any layer is open.
  anyOpen(): boolean;
  // Closes the innermost open layer, if any, and says whether one was.
  back(): boolean;
  register(layer: BackLayer): () => void;
}

export function createBackStack(pinnedBack: () => boolean = () => false): BackStack {
  const layers: BackLayer[] = [];
  return {
    anyOpen: () => layers.some((layer) => layer.isOpen()),
    back() {
      if (pinnedBack()) {
        return true;
      }
      for (let index = layers.length - 1; index >= 0; index--) {
        const layer = layers[index]!;
        if (layer.isOpen()) {
          layer.back();
          return true;
        }
      }
      return false;
    },
    register(layer) {
      layers.push(layer);
      return () => {
        const index = layers.indexOf(layer);
        if (index >= 0) {
          layers.splice(index, 1);
        }
      };
    },
  };
}

export type BackOutcome = "closed" | "none" | "paused";

// One back press: the innermost open layer closes, or the Paused card opens where it can (in
// flight and on Ada's room page), or nothing happens.
export function pressBack(stack: BackStack, pausable: boolean, pause: () => void): BackOutcome {
  if (stack.back()) {
    return "closed";
  }
  if (pausable) {
    pause();
    return "paused";
  }
  return "none";
}
