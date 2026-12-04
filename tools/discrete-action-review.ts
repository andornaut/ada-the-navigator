import { createHash } from "node:crypto";

import ts from "typescript";

import type { ActionBindingFinding, DiscreteActionSource } from "./discrete-action-architecture.ts";

/**
 * Why a reviewed listener needs no registered action binding, or why a bound control's binding is
 * proven at runtime rather than by the census.
 * - bound: the control is bound through the registered action binding; its probe drives it.
 * - continuous: flight, aim, pan, pinch or zoom state that a gesture updates while it lasts.
 * - cancellation: resets held input or invalidates the current press.
 * - focus: moves focus only.
 * - audio-unlock: opens or resumes the audio context and leaves the event to its owner.
 * - device-shortcut: a keyboard or mouse shortcut, one action per fresh press, never on a repeat.
 * - cutscene-skip: completes the running cutscene and suppresses the rest of the gesture.
 * - keyboard-navigation: arrow keys step the current selection.
 * - refusal: may only cancel a native click before the bound action's owner sees it.
 */
export const DISCRETE_ACTION_VERDICTS = [
  "audio-unlock",
  "bound",
  "cancellation",
  "continuous",
  "cutscene-skip",
  "device-shortcut",
  "focus",
  "keyboard-navigation",
  "refusal",
] as const;
export type DiscreteActionVerdict = (typeof DISCRETE_ACTION_VERDICTS)[number];

/**
 * A census finding reviewed against the click-to-hold rule. The digest pins the finding's text,
 * the same-file declaration its listener callback names and each declaration in `pins`, so an edit
 * to any of them reopens the review. A callback the file does not declare (a member of another
 * object or a parameter) must name its declaration in `pins`. The probe test drives the actual
 * callback with recorded collaborators and asserts the whole effect of each gesture, which also
 * covers the helpers the callback calls.
 */
export interface DiscreteActionReview {
  readonly path: string;
  readonly kind: ActionBindingFinding["kind"];
  readonly digest: string;
  /** "path#Name" or "path#Class.member" declarations the callback runs. */
  readonly pins?: readonly string[];
  readonly verdict: DiscreteActionVerdict;
  readonly reason: string;
  readonly probe: { readonly file: string; readonly title: string };
}

export interface DigestedFinding extends ActionBindingFinding {
  readonly digest: string;
  /** The listener callback is declared outside this file, so a review must pin it. */
  readonly external: boolean;
  /** For an open finding: its digest under each pin list a review of the same path and kind uses. */
  readonly pinned?: readonly { readonly digest: string; readonly pins: readonly string[] }[];
}

export interface DiscreteActionReviewResult {
  readonly reviewed: readonly (DigestedFinding & { readonly review: DiscreteActionReview })[];
  readonly unreviewed: readonly DigestedFinding[];
  /** Reviews that match no current finding: the listener changed or is gone. */
  readonly stale: readonly DiscreteActionReview[];
  /** Matched reviews of an external callback that pin nothing. */
  readonly unpinned: readonly DiscreteActionReview[];
}

const LISTENER_METHODS = new Set(["addEventListener", "on", "once"]);

const normalized = (text: string) => text.replaceAll(/\s+/gu, " ").trim();

function findNode(source: ts.SourceFile, finding: ActionBindingFinding): ts.Node | undefined {
  let found: ts.Node | undefined;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (
      source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 === finding.line &&
      node.getText(source) === finding.source
    ) {
      found = node;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function declaredIn(statements: readonly ts.Statement[], name: string): ts.Node | undefined {
  for (const statement of statements) {
    if (
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
      statement.name?.text === name
    ) {
      return statement;
    }
    if (ts.isVariableStatement(statement)) {
      const declaration = statement.declarationList.declarations.find(
        (candidate) => ts.isIdentifier(candidate.name) && candidate.name.text === name,
      );
      if (declaration) {
        return declaration;
      }
    }
  }
  return undefined;
}

/** The nearest same-file declaration of a callback identifier; a parameter counts as external. */
function localDeclaration(identifier: ts.Identifier): ts.Node | undefined {
  for (let scope: ts.Node | undefined = identifier.parent; scope; scope = scope.parent) {
    if (ts.isFunctionLike(scope)) {
      if (
        scope.parameters.some(
          (parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === identifier.text,
        )
      ) {
        return undefined;
      }
    }
    if (ts.isBlock(scope) || ts.isSourceFile(scope) || ts.isModuleBlock(scope)) {
      const declaration = declaredIn(scope.statements, identifier.text);
      if (declaration) {
        return declaration;
      }
    }
  }
  return undefined;
}

function pinnedDeclaration(
  sources: ReadonlyMap<string, ts.SourceFile>,
  pin: string,
): ts.Node | undefined {
  const [path, name] = pin.split("#");
  const source = path === undefined ? undefined : sources.get(path);
  if (!source || !name) {
    return undefined;
  }
  const [owner, member] = name.split(".");
  const declaration = owner === undefined ? undefined : declaredIn(source.statements, owner);
  if (member === undefined) {
    return declaration;
  }
  return declaration && ts.isClassDeclaration(declaration)
    ? declaration.members.find(
        (candidate) =>
          candidate.name !== undefined &&
          ts.isIdentifier(candidate.name) &&
          candidate.name.text === member,
      )
    : undefined;
}

function digestFinding(
  sources: ReadonlyMap<string, ts.SourceFile>,
  finding: ActionBindingFinding,
  pins: readonly string[],
): DigestedFinding {
  const source = sources.get(finding.path);
  const node = source && findNode(source, finding);
  const parts = [finding.kind, finding.path, normalized(finding.source)];
  let external = false;
  if (
    node &&
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    LISTENER_METHODS.has(node.expression.name.text)
  ) {
    const callback = node.arguments[1];
    if (callback && ts.isIdentifier(callback)) {
      const declaration = localDeclaration(callback);
      external = declaration === undefined;
      parts.push(declaration ? normalized(declaration.getText(source)) : "external");
    } else if (callback && !ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) {
      external = true;
    }
  }
  for (const pin of pins) {
    const declaration = pinnedDeclaration(sources, pin);
    parts.push(
      `${pin}: ${declaration ? normalized(declaration.getText(declaration.getSourceFile())) : "missing"}`,
    );
  }
  const digest = createHash("sha256").update(parts.join("\n")).digest("hex").slice(0, 16);
  return { ...finding, digest, external };
}

/**
 * Matches each blocking census finding to one review by path, kind and digest. A finding with no
 * matching review stays open, and so does a review with no matching finding.
 */
export function reviewDiscreteActionFindings(
  context: {
    readonly reviews: readonly DiscreteActionReview[];
    readonly sources: readonly DiscreteActionSource[];
  },
  findings: readonly ActionBindingFinding[],
): DiscreteActionReviewResult {
  const sources = new Map(
    context.sources.map(({ path, text }) => [
      path,
      ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
    ]),
  );
  const open = [...context.reviews];
  const reviewed: (DigestedFinding & { readonly review: DiscreteActionReview })[] = [];
  const unreviewed: DigestedFinding[] = [];
  const unpinned: DiscreteActionReview[] = [];
  for (const finding of findings) {
    let matched = false;
    for (const [index, review] of open.entries()) {
      if (review.path !== finding.path || review.kind !== finding.kind) {
        continue;
      }
      const digested = digestFinding(sources, finding, review.pins ?? []);
      if (digested.digest === review.digest) {
        open.splice(index, 1);
        reviewed.push({ ...digested, review });
        if (digested.external && !review.pins?.length) {
          unpinned.push(review);
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      const pinLists = [
        ...new Map(
          context.reviews
            .filter(
              (review) =>
                review.path === finding.path && review.kind === finding.kind && review.pins?.length,
            )
            .map((review) => [JSON.stringify(review.pins), review.pins!] as const),
        ).values(),
      ];
      unreviewed.push({
        ...digestFinding(sources, finding, []),
        ...(pinLists.length
          ? {
              pinned: pinLists.map((pins) => ({
                digest: digestFinding(sources, finding, pins).digest,
                pins,
              })),
            }
          : {}),
      });
    }
  }
  return { reviewed, stale: open, unpinned, unreviewed };
}
