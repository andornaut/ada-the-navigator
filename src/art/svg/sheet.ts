import { isNonEmptyString } from "@andornaut/game-kit/runtime/json";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const XMLNS_NAMESPACE = "http://www.w3.org/2000/xmlns/";
const PLACEMENT_ATTRIBUTES = ["id", "x", "y"];

/** Remove only plain placement attributes from XMLSerializer's opening tag. */
function stripPlacement(xml: string): string | undefined {
  if (!xml.startsWith("<svg")) {
    return undefined;
  }
  // A sticky token accounts for each root attribute, including quoted delimiters in its value.
  const attribute = / ([A-Za-z_][A-Za-z0-9_.-]*)="[^"<]*"/y;
  let cursor = 4;
  let kept = 0;
  let result = "";
  while (xml[cursor] === " ") {
    attribute.lastIndex = cursor;
    const token = attribute.exec(xml);
    if (!token) {
      return undefined;
    }
    if (PLACEMENT_ATTRIBUTES.includes(token[1]!)) {
      result += xml.slice(kept, cursor);
      kept = attribute.lastIndex;
    }
    cursor = attribute.lastIndex;
  }
  return xml[cursor] === ">" || xml.startsWith("/>", cursor) ? result + xml.slice(kept) : undefined;
}

function standaloneSvg(frame: Element): string {
  const serializer = new XMLSerializer();
  if (
    frame.prefix === null &&
    Array.from(frame.attributes).every(
      (attr) =>
        (attr.namespaceURI === null && attr.name !== "xmlns") ||
        (attr.namespaceURI === XMLNS_NAMESPACE &&
          attr.name === "xmlns" &&
          attr.value === SVG_NAMESPACE),
    )
  ) {
    // Namespace-qualified roots and attributes use the original clone path.
    const stripped = stripPlacement(serializer.serializeToString(frame));
    if (stripped !== undefined) {
      return stripped;
    }
  }
  const standalone = frame.cloneNode(true) as Element;
  for (const attribute of PLACEMENT_ATTRIBUTES) {
    standalone.removeAttribute(attribute);
  }
  return serializer.serializeToString(standalone);
}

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

/** An SVG sheet: roots side by side in one parent, each a frame of its own. */
export interface VectorSheet {
  /** The sheet's own children with this id: one in a valid sheet. */
  members(id: string): readonly Element[];
  /** Where the sheet holds the frame with this id, or undefined when it holds no one such frame. */
  box(id: string): SheetBox | undefined;
  /** The sheet's own size. */
  readonly size: Pick<SheetBox, "height" | "width">;
}

// An opening SVG tag, whose quoted values can hold any character, or a closing one.
const SVG_TAG = /<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>|<\/svg\s*>/gu;
const TAG_ID = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/u;

/** A tag's numeric attribute, 0 when absent as SVG reads a place. */
const tagNumber = (name: "height" | "width" | "x" | "y", tag: string): number =>
  Number(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "u").exec(tag)?.[1] ?? 0);

let parser: DOMParser | undefined;

/**
 * A sheet read from its text, or undefined for text that is no SVG document. A sheet can be over
 * a megabyte, so it is never parsed whole: each frame is parsed alone when it is asked for.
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
  return {
    box: (member) => {
      const [span, ...others] = spans.get(member) ?? [];
      const tag = others.length === 0 ? span?.match(SVG_TAG)?.[0] : undefined;
      return tag ? { ...sized(tag), x: tagNumber("x", tag), y: tagNumber("y", tag) } : undefined;
    },
    members: (member) =>
      (spans.get(member) ?? []).flatMap((span) => {
        parser ??= new DOMParser();
        const root = parser.parseFromString(`${open}${span}</svg>`, "text/xml").documentElement;
        return Array.from(root.children).filter((child) => child.id === member);
      }),
    size: sized(open),
  };
}

/** Extract one independent SVG root at its original intrinsic size. */
export function vectorSheetSource(
  sheet: Pick<VectorSheet, "members"> | undefined,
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
  const matches = sheet.members(member);
  const frame = matches[0];
  const viewBox = frame
    ?.getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/u)
    .map(Number);
  const expectedWidth = intrinsicWidth ?? width;
  const expectedHeight = intrinsicHeight ?? height;
  // A display-sized root may instead be authored at its raw frame size, as the enemy fleet
  // producer writes every hull and part root.
  const rootWidth = Number(frame?.getAttribute("width"));
  const rootHeight = Number(frame?.getAttribute("height"));
  const sized =
    (rootWidth === expectedWidth && rootHeight === expectedHeight) ||
    (intrinsicWidth !== undefined && rootWidth === width && rootHeight === height);
  if (
    matches.length !== 1 ||
    frame?.localName !== "svg" ||
    frame.namespaceURI !== SVG_NAMESPACE ||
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
  const encoded = btoa(standaloneSvg(frame));
  return `data:image/svg+xml;base64,${encoded}`;
}
