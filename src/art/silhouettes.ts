type Frame = {
  readonly cutHeight: number;
  readonly cutWidth: number;
  readonly cutX: number;
  readonly cutY: number;
  readonly name: string | number;
  readonly source: { readonly image: object | null; readonly scaleMode: number };
  readonly texture: { readonly key: string };
};

type Entry = {
  readonly bytes: number;
  readonly frame: Frame;
  readonly reusable: boolean;
  scale: number;
};

// RGBA texels per copy. The array and WebGL copies together can use twice this allowance. It
// holds the spin and heading frames of the rocks and craft of one fight, which come round again
// within seconds, so each silhouette is built once. Only memory bounds the count.
export const MAX_IDLE_BYTES = 16 * 1024 * 1024;

/** Owns visible silhouettes and a bounded cache of recently drawn image frames. */
export class Silhouettes {
  private readonly held = new Map<string, Entry>();
  private readonly marked = new Set<string>();
  private readonly sourceIds = new WeakMap<object, number>();
  private nextSource = 0;
  private release: (() => void) | undefined;

  bindTextureStore(textures: {
    exists(key: string): boolean;
    remove(key: string): unknown;
  }): (() => void) | undefined {
    if (this.release) {
      return undefined;
    }
    const release = () => {
      if (this.release !== release) {
        return;
      }
      this.release = undefined;
      for (const key of this.held.keys()) {
        if (textures.exists(key)) {
          textures.remove(key);
        }
      }
      this.held.clear();
      this.marked.clear();
    };
    this.release = release;
    return release;
  }

  use(frame: Frame, scale: number): string | undefined {
    const key = this.key(frame);
    if (!key) {
      return undefined;
    }
    const entry = this.held.get(key) ?? {
      bytes: Math.max(1, frame.cutWidth) * Math.max(1, frame.cutHeight) * 4,
      frame,
      reusable: frame.source.image instanceof HTMLImageElement,
      scale,
    };
    entry.scale = scale;
    if (!this.marked.has(key)) {
      this.held.delete(key);
      this.held.set(key, entry);
      this.marked.add(key);
    }
    return key;
  }

  /** Whether the frame's silhouette is held. */
  holds(frame: Frame): boolean {
    const key = this.key(frame);
    return key !== undefined && this.held.has(key);
  }

  /** RGBA texels of the silhouettes held, shown and idle. */
  heldBytes(): number {
    let bytes = 0;
    for (const entry of this.held.values()) {
      bytes += entry.bytes;
    }
    return bytes;
  }

  sweep(scale: number, inUse: (key: string) => boolean, remove: (key: string) => void): void {
    const idle: [string, number][] = [];
    let bytes = 0;
    for (const [key, entry] of this.held) {
      if (this.marked.has(key) || inUse(key)) {
        continue;
      }
      if (!entry.reusable || entry.scale !== scale || this.key(entry.frame) !== key) {
        this.held.delete(key);
        remove(key);
        continue;
      }
      idle.push([key, entry.bytes]);
      bytes += entry.bytes;
    }
    // The least recently drawn go first.
    for (const [key, size] of idle) {
      if (bytes <= MAX_IDLE_BYTES) {
        break;
      }
      bytes -= size;
      this.held.delete(key);
      remove(key);
    }
    this.marked.clear();
  }

  private key(frame: Frame): string | undefined {
    const image = frame.source?.image;
    if (!image || !frame.texture) {
      return undefined;
    }
    let id = this.sourceIds.get(image);
    if (id === undefined) {
      id = ++this.nextSource;
      this.sourceIds.set(image, id);
    }
    const { cutHeight, cutWidth, cutX, cutY } = frame;
    const traced = `${frame.texture.key}#${String(frame.name)}`;
    const region = `${cutWidth}x${cutHeight}:${cutX},${cutY}`;
    return `keyline:${traced}@${region}:${id}:${frame.source.scaleMode}`;
  }
}
