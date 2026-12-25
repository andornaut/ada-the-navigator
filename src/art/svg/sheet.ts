import { isNonEmptyString } from "@andornaut/game-kit/runtime/json";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const PLACEMENT_ATTRIBUTES = ["id", "x", "y"];

export function vectorSheetKey(path: string): string {
  return `vector-sheet:${path}`;
}

/** A frame's place and size in its sheet. */
export interface SheetBox {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/** A frame of a sheet, whose opening tag holds only `FRAME_ATTRIBUTES`. */
interface SheetFrame {
  readonly attributes: ReadonlyMap<string, string>;
  /** The frame as a document of its own, without its place in the sheet. */
  readonly svg: string;
}

/** An SVG sheet: roots side by side in one parent, each a frame of its own. */
export interface VectorSheet {
  /** Where the sheet holds the frame with this id, or undefined when it holds no one such frame. */
  box(id: string): SheetBox | undefined;
  /** The one frame with this id, or undefined when the sheet holds no one such frame. */
  frame(id: string): SheetFrame | undefined;
  /** The sheet's own size. */
  readonly size: Pick<SheetBox, "height" | "width">;
}

// An opening SVG tag, whose quoted values can hold any character, or a closing one.
const SVG_TAG = /<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>|<\/svg\s*>/gu;
const TAG_ID = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/u;

const FRAME_ATTRIBUTES = [...PLACEMENT_ATTRIBUTES, "height", "viewBox", "width", "xmlns"];

/** Reads a frame from its text, or undefined when its opening tag holds any other attribute. */
function sheetFrame(span: string): SheetFrame | undefined {
  const attributes = new Map<string, string>();
  const attribute = /\s+([A-Za-z]+)="([^"<&]*)"/y;
  let end = 4;
  let kept = "";
  for (;;) {
    attribute.lastIndex = end;
    const token = attribute.exec(span);
    if (!token) {
      break;
    }
    const [text, name, value] = token as unknown as [string, string, string];
    if (attributes.has(name) || !FRAME_ATTRIBUTES.includes(name)) {
      return undefined;
    }
    attributes.set(name, value);
    kept += name === "xmlns" || PLACEMENT_ATTRIBUTES.includes(name) ? "" : text;
    end = attribute.lastIndex;
  }
  return /^\s*\/?>/u.test(span.slice(end)) &&
    (attributes.get("xmlns") ?? SVG_NAMESPACE) === SVG_NAMESPACE
    ? { attributes, svg: `<svg xmlns="${SVG_NAMESPACE}"${kept}${span.slice(end)}` }
    : undefined;
}

/** A tag's numeric attribute, 0 when absent as SVG reads a place. */
const tagNumber = (name: "height" | "width" | "x" | "y", tag: string): number =>
  Number(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "u").exec(tag)?.[1] ?? 0);

/**
 * A sheet read from its text, or undefined for text that is no SVG document. A sheet can be over
 * a megabyte, so its frames are cut from the text and never parsed as a document.
 */
export function vectorSheet(text: string): VectorSheet | undefined {
  const spans = new Map<string, string[]>();
  let open = "";
  let depth = 0;
  let start = 0;
  let id: string | undefined;
  let closed = false;
  for (const { 0: tag, index } of text.matchAll(SVG_TAG)) {
    const closing = tag.startsWith("</");
    if (closed || (closing && depth === 0)) {
      return undefined;
    }
    if (!closing && depth === 0) {
      open = tag;
    } else if (!closing && depth === 1) {
      start = index;
      const match = TAG_ID.exec(tag);
      id = match?.[1] ?? match?.[2];
    }
    const empty = tag.endsWith("/>");
    depth += closing ? -1 : empty ? 0 : 1;
    if (depth === 1 && (closing || empty) && id !== undefined) {
      const span = text.slice(start, index + tag.length);
      const same = spans.get(id);
      if (same) {
        same.push(span);
      } else {
        spans.set(id, [span]);
      }
      id = undefined;
    }
    closed = depth === 0;
  }
  if (!closed) {
    return undefined;
  }
  const sized = (tag: string) => ({
    height: tagNumber("height", tag),
    width: tagNumber("width", tag),
  });
  const only = (member: string) => {
    const same = spans.get(member);
    return same?.length === 1 ? same[0] : undefined;
  };
  return {
    box: (member) => {
      const tag = only(member)?.match(SVG_TAG)?.[0];
      return tag ? { ...sized(tag), x: tagNumber("x", tag), y: tagNumber("y", tag) } : undefined;
    },
    frame: (member) => {
      const span = only(member);
      // A prefix the sheet's root declares would be lost with the root.
      return span && !/\sxmlns:/u.test(open) ? sheetFrame(span) : undefined;
    },
    size: sized(open),
  };
}

/** Extract one independent SVG root at its original intrinsic size. */
export function vectorSheetSource(
  sheet: Pick<VectorSheet, "frame"> | undefined,
  path: string,
  {
    height,
    id,
    intrinsicHeight,
    intrinsicWidth,
    svgSheetMember,
    width,
  }: {
    readonly height: number;
    readonly id: string;
    readonly intrinsicHeight?: number;
    readonly intrinsicWidth?: number;
    readonly svgSheetMember?: string;
    readonly width: number;
  },
  viewBoxOrigin: { readonly x: number; readonly y: number } = { x: 0, y: 0 },
): string {
  if (!sheet) {
    throw new Error(`Invalid vector sheet: ${path}`);
  }
  const member = svgSheetMember === undefined ? id : svgSheetMember;
  if (!isNonEmptyString(member)) {
    throw new Error(`Invalid frame ${id} in vector sheet: ${path}`);
  }
  const frame = sheet.frame(member);
  const viewBox = frame?.attributes
    .get("viewBox")
    ?.trim()
    .split(/[\s,]+/u)
    .map(Number);
  const expectedWidth = intrinsicWidth ?? width;
  const expectedHeight = intrinsicHeight ?? height;
  // A display-sized root may instead be authored at its raw frame size, as the enemy fleet
  // producer writes every hull and part root.
  const rootWidth = Number(frame?.attributes.get("width"));
  const rootHeight = Number(frame?.attributes.get("height"));
  const sized =
    (rootWidth === expectedWidth && rootHeight === expectedHeight) ||
    (intrinsicWidth !== undefined && rootWidth === width && rootHeight === height);
  if (
    !frame ||
    viewBox?.length !== 4 ||
    !Number.isFinite(viewBoxOrigin.x) ||
    !Number.isFinite(viewBoxOrigin.y) ||
    viewBox[0] !== viewBoxOrigin.x ||
    viewBox[1] !== viewBoxOrigin.y ||
    viewBox[2] !== width ||
    viewBox[3] !== height ||
    !sized
  ) {
    throw new Error(`Invalid frame ${id} in vector sheet: ${path}`);
  }
  return `data:image/svg+xml;base64,${btoa(frame.svg)}`;
}
