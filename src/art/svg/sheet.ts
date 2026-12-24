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

/** A frame whose text stands alone: its opening tag holds only `PLAIN_ATTRIBUTES`. */
export interface PlainFrame {
  readonly attributes: ReadonlyMap<string, string>;
  /** The frame as a document of its own, without its place in the sheet. */
  readonly svg: string;
}

/** An SVG sheet: roots side by side in one parent, each a frame of its own. */
export interface VectorSheet {
  /** The sheet's own children with this id: one in a valid sheet. */
  members(id: string): readonly Element[];
  /** The one frame with this id from the sheet's text, unparsed, or undefined to parse it. */
  plain?(id: string): PlainFrame | undefined;
  /** Where the sheet holds the frame with this id, or undefined when it holds no one such frame. */
  box(id: string): SheetBox | undefined;
  /** The sheet's own size. */
  readonly size: Pick<SheetBox, "height" | "width">;
}

// An opening SVG tag, whose quoted values can hold any character, or a closing one.
const SVG_TAG = /<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>|<\/svg\s*>/gu;
const TAG_ID = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/u;

const PLAIN_ATTRIBUTES = [...PLACEMENT_ATTRIBUTES, "height", "viewBox", "width", "xmlns"];

/** Reads a frame's text without parsing it, or undefined when its opening tag is not plain. */
function plainFrame(span: string): PlainFrame | undefined {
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
    if (attributes.has(name) || !PLAIN_ATTRIBUTES.includes(name)) {
      return undefined;
    }
    attributes.set(name, value);
    kept += PLACEMENT_ATTRIBUTES.includes(name) ? "" : text;
    end = attribute.lastIndex;
  }
  return /^\s*\/?>/u.test(span.slice(end)) && attributes.get("xmlns") === SVG_NAMESPACE
    ? { attributes, svg: `<svg${kept}${span.slice(end)}` }
    : undefined;
}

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
    plain: (member) => {
      const [span, ...others] = spans.get(member) ?? [];
      // A prefix the sheet's root declares would be lost with the root.
      return span && others.length === 0 && !/\sxmlns:/u.test(open) ? plainFrame(span) : undefined;
    },
    size: sized(open),
  };
}

/** Extract one independent SVG root at its original intrinsic size. */
export function vectorSheetSource(
  sheet: Pick<VectorSheet, "members" | "plain"> | undefined,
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
  const plain = sheet.plain?.(member);
  const matches = plain ? [] : sheet.members(member);
  const frame = matches[0];
  const attribute = (name: string) => plain?.attributes.get(name) ?? frame?.getAttribute(name);
  const viewBox = attribute("viewBox")
    ?.trim()
    .split(/[\s,]+/u)
    .map(Number);
  const expectedWidth = intrinsicWidth ?? width;
  const expectedHeight = intrinsicHeight ?? height;
  // A display-sized root may instead be authored at its raw frame size, as the enemy fleet
  // producer writes every hull and part root.
  const rootWidth = Number(attribute("width"));
  const rootHeight = Number(attribute("height"));
  const sized =
    (rootWidth === expectedWidth && rootHeight === expectedHeight) ||
    (intrinsicWidth !== undefined && rootWidth === width && rootHeight === height);
  const single =
    matches.length === 1 && frame?.localName === "svg" && frame.namespaceURI === SVG_NAMESPACE;
  if (
    !(plain || single) ||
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
  const encoded = btoa(plain ? plain.svg : standaloneSvg(frame!));
  return `data:image/svg+xml;base64,${encoded}`;
}
