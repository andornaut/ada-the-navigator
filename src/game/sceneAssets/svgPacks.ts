// The browser keeps a document for every SVG image. Each document runs timers of its own for the
// seconds after it loads, and every task of the page takes longer the more documents there are. A
// flight loads over a thousand sheet frames, so here the frames that start together are drawn from
// one SVG image, and each texture gives up its pixels once the GPU has them.

/** The loader file fields this module uses. */
export interface PackedFile {
  /** Set for a file that needs an image of its own. */
  alone?: boolean;
  readonly base64?: boolean;
  readonly config: {
    readonly height?: number;
    readonly scale?: number;
    readonly width?: number;
  };
  data: unknown;
  readonly key: string;
  onProcess: () => void;
  readonly onProcessComplete: () => void;
  readonly type: string;
  readonly xhrLoader: { readonly responseText: string } | null;
}

interface PackLoader {
  off(event: string, listener: (...args: never[]) => void): unknown;
  on(event: string, listener: (...args: never[]) => void): unknown;
}

/** An RGBA picture, as ImageData holds it. */
interface Picture {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly height: number;
  readonly width: number;
}

export interface PackPorts {
  /** Makes the texture source of one frame. */
  readonly image: (picture: Picture) => unknown;
  readonly now: () => number;
  /** Runs a step in a later task. */
  readonly later: (step: () => void) => void;
  /** Draws an SVG of this size once and hands over its pixels, or undefined if it cannot. */
  readonly rasterise: (
    svg: string,
    size: { readonly height: number; readonly width: number },
    done: (picture: Picture | undefined) => void,
  ) => void;
  /** Runs once a frame's texture has been made. */
  readonly loaded: (key: string, picture: Picture) => void;
}

/** The most frames and texels one image holds, and how long one task makes textures for, in ms. */
export const PACK = { frames: 48, sliceMs: 4, texels: 512 * 1024, width: 1024 } as const;

/** Clear texels between two frames, so neither's edge reaches the other. */
const GAP = 2;

const ROOT_TAG = /^<svg(?=[\s>])(?:[^>"']|"[^"]*"|'[^']*')*>/u;
const SIZE_ATTRIBUTES = /\s(?:width|height|x|y)\s*=\s*(?:"[^"]*"|'[^']*')/gu;
/** Names that would clash, or reach outside their frame, in a document frames share. */
const SHARED_NAMES = /\sid\s*=|url\(|href\s*=|<style|<script/u;

interface PackFrame {
  readonly body: string;
  readonly file: PackedFile;
  readonly fallback: () => void;
  readonly height: number;
  readonly tag: string;
  readonly width: number;
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "u").exec(tag);
  return match?.[1] ?? match?.[2];
}

/** The frame a file draws, or undefined when it needs an image of its own. */
function packFrame(file: PackedFile, fallback: () => void): PackFrame | undefined {
  const text = file.xhrLoader?.responseText ?? "";
  const tag = ROOT_TAG.exec(text)?.[0];
  if (!tag || tag.endsWith("/>") || !attribute(tag, "viewBox") || SHARED_NAMES.test(text)) {
    return undefined;
  }
  const { scale = 1 } = file.config;
  const width = file.config.width ?? Number.parseFloat(attribute(tag, "width") ?? "") * scale;
  const height = file.config.height ?? Number.parseFloat(attribute(tag, "height") ?? "") * scale;
  // The whole texels the browser gives an image of this size, whose picture keeps its exact scale.
  const texels = { height: Math.round(height), width: Math.round(width) };
  if (
    !(width >= 1 && height >= 1) ||
    texels.width > PACK.width ||
    texels.width * texels.height > PACK.texels
  ) {
    return undefined;
  }
  return {
    body: text.slice(tag.length),
    fallback,
    file,
    height: texels.height,
    tag: `${tag.replace(SIZE_ATTRIBUTES, "").slice(0, -1)} width="${width}" height="${height}"`,
    width: texels.width,
  };
}

interface Placed {
  readonly frame: PackFrame;
  readonly x: number;
  readonly y: number;
}

/** Places the frames in rows, and the size that holds them. */
function placeFrames(frames: readonly PackFrame[]): {
  readonly height: number;
  readonly placed: readonly Placed[];
  readonly width: number;
} {
  const placed: Placed[] = [];
  let [x, y, row, width] = [0, 0, 0, 0];
  for (const frame of frames) {
    if (x > 0 && x + frame.width > PACK.width) {
      y += row + GAP;
      x = 0;
      row = 0;
    }
    placed.push({ frame, x, y });
    width = Math.max(width, x + frame.width);
    x += frame.width + GAP;
    row = Math.max(row, frame.height);
  }
  return { height: y + row, placed, width };
}

function cut({ data, width: stride }: Picture, { frame, x, y }: Placed): Picture {
  const { height, width } = frame;
  const cell = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * stride + x) * 4;
    cell.set(data.subarray(from, from + width * 4), row * width * 4);
  }
  return { data: cell, height, width };
}

/**
 * Draws the inline SVGs the loader takes from now on from shared images: those a task starts go
 * together, up to PACK's limits. A file no image can share is drawn as the loader draws it.
 * Returns the call that stops, and drops the frames not yet drawn.
 */
export function packInlineSvgs(loader: PackLoader, ports: PackPorts): () => void {
  let waiting: PackFrame[] = [];
  let texels = 0;
  let scheduled = false;
  let stopped = false;

  const finish = (picture: Picture, placed: readonly Placed[], from: number): void => {
    if (stopped) {
      return;
    }
    const started = ports.now();
    let next = from;
    do {
      const place = placed[next++]!;
      const { file } = place.frame;
      const cell = cut(picture, place);
      file.data = ports.image(cell);
      file.onProcessComplete();
      ports.loaded(file.key, cell);
    } while (next < placed.length && ports.now() - started < PACK.sliceMs);
    if (next < placed.length) {
      ports.later(() => finish(picture, placed, next));
    }
  };

  const draw = (): void => {
    const frames = waiting;
    waiting = [];
    texels = 0;
    if (stopped || frames.length === 0) {
      return;
    }
    const { height, placed, width } = placeFrames(frames);
    const roots = placed.map(({ frame, x, y }) => `${frame.tag} x="${x}" y="${y}">${frame.body}`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${roots.join("")}</svg>`;
    ports.rasterise(svg, { height, width }, (picture) => {
      if (stopped) {
        return;
      }
      if (picture) {
        finish(picture, placed, 0);
      } else {
        for (const { fallback } of frames) {
          fallback();
        }
      }
    });
  };

  const added = (_key: string, _type: string, _loader: unknown, file: PackedFile): void => {
    if (file.type !== "svg") {
      return;
    }
    const fallback = file.onProcess.bind(file);
    file.onProcess = () => {
      const frame = file.base64 && !file.alone ? packFrame(file, fallback) : undefined;
      if (!frame) {
        fallback();
        return;
      }
      const size = frame.width * frame.height;
      if (waiting.length >= PACK.frames || texels + size > PACK.texels) {
        draw();
      }
      waiting.push(frame);
      texels += size;
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(() => {
          scheduled = false;
          draw();
        });
      }
    };
  };
  loader.on("addfile", added);
  return () => {
    stopped = true;
    waiting = [];
    loader.off("addfile", added);
  };
}

let raster: CanvasRenderingContext2D | null | undefined;

/** The page's ports, but for what happens to a loaded texture. */
export const pagePackPorts: Omit<PackPorts, "loaded"> = {
  image: ({ data, height, width }) => new ImageData(data, width, height),
  later: (step) => {
    setTimeout(step, 0);
  },
  now: () => performance.now(),
  rasterise: (svg, { height, width }, done) => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    const end = (picture?: Picture): void => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
      // The document goes with its image's source.
      image.removeAttribute("src");
      done(picture);
    };
    image.onload = () => {
      raster ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      if (!raster) {
        end();
        return;
      }
      raster.canvas.width = width;
      raster.canvas.height = height;
      raster.drawImage(image, 0, 0);
      end(raster.getImageData(0, 0, width, height));
    };
    image.onerror = () => end();
    image.src = url;
  },
};
