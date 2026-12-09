import { posix } from "node:path";

import ts from "typescript";

export interface ActionBindingFinding {
  readonly kind:
    | "raw-discrete"
    | "raw-standard-button"
    | "gesture-review"
    | "unresolved-event"
    | "legacy-root"
    | "unbound-discrete"
    | "non-action"
    | "registered-action";
  readonly classification?:
    | "suppressor"
    | "drag-state"
    | "editing-state"
    | "unclassified"
    | "keyboard-focus"
    | "registered-keyboard"
    | "continuous-state";
  readonly evidence?: string;
  readonly line: number;
  readonly path: string;
  readonly source: string;
}

export interface DiscreteActionSource {
  readonly path: string;
  readonly text: string;
}

export interface FactoryAssociation {
  readonly exportName: string;
  readonly line: number;
  readonly members: readonly string[];
  readonly path: string;
}

type RuntimeAssertionKind = "live-root";

interface AssertionSite {
  readonly line: number;
  readonly path: string;
  readonly source: string;
}

interface ScanContext {
  readonly actionModules: ReadonlySet<ts.SourceFile>;
  /** Ada's root factories: createAdaActionRoot and adaActions, the only authenticated roots. */
  readonly rootExports: ReadonlySet<ts.FunctionDeclaration>;
  readonly lexicalDeclarations: (node: ts.Identifier) => readonly ts.Declaration[] | undefined;
  readonly factories: Map<string, ReadonlySet<string>>;
  readonly sources: ReadonlyMap<string, ts.SourceFile>;
}

function localModule(
  sources: ScanContext["sources"],
  source: ts.SourceFile,
  specifier: string,
): ts.SourceFile | undefined {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return undefined;
  }
  const path = posix.normalize(posix.join(posix.dirname(source.fileName), specifier));
  const target = sources.get(path);
  return target?.isDeclarationFile ? undefined : target;
}

function localValueImport(
  context: ScanContext,
  node: ts.Identifier,
):
  | { readonly binding: ts.ImportSpecifier; readonly name: string; readonly target: ts.SourceFile }
  | undefined {
  const declarations = context.lexicalDeclarations(node);
  const item = declarations?.length === 1 ? declarations[0] : undefined;
  if (!item || !ts.isImportSpecifier(item)) {
    return undefined;
  }
  const clause = item.parent.parent;
  const statement = clause.parent;
  if (
    item.isTypeOnly ||
    clause.isTypeOnly ||
    !ts.isImportDeclaration(statement) ||
    !ts.isStringLiteral(statement.moduleSpecifier)
  ) {
    return undefined;
  }
  const target = localModule(context.sources, node.getSourceFile(), statement.moduleSpecifier.text);
  return target && { binding: item, name: item.propertyName?.text ?? item.name.text, target };
}

// These pinned Phaser exports are library lifecycle notifications, outside the input lifecycle.
const PHASER_LIFECYCLE_EVENTS = new Map([
  ["Loader.Events.ADD", "addfile"],
  ["Loader.Events.FILE_COMPLETE", "filecomplete"],
  ["Renderer.Events.RESTORE_WEBGL", "restorewebgl"],
  ["Scale.Events.RESIZE", "resize"],
  ["Scenes.Events.PRE_RENDER", "prerender"],
]);

function phaserLifecycleEvent(context: ScanContext, node: ts.Expression): string | undefined {
  if (
    !ts.isPropertyAccessExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression) ||
    node.expression.name.text !== "Events" ||
    !ts.isIdentifier(node.expression.expression)
  ) {
    return undefined;
  }
  const declarations = context.lexicalDeclarations(node.expression.expression);
  const item = declarations?.length === 1 ? declarations[0] : undefined;
  if (!item || !ts.isImportSpecifier(item) || item.isTypeOnly || item.parent.parent.isTypeOnly) {
    return undefined;
  }
  const statement = item.parent.parent.parent;
  if (
    !ts.isStringLiteral(statement.moduleSpecifier) ||
    statement.moduleSpecifier.text !== "phaser"
  ) {
    return undefined;
  }
  return PHASER_LIFECYCLE_EVENTS.get(
    `${item.propertyName?.text ?? item.name.text}.Events.${node.name.text}`,
  );
}

function importedEventLiteral(context: ScanContext, node: ts.Identifier): string | undefined {
  const imported = localValueImport(context, node);
  return (
    imported && exportedEventLiteral(context.sources, imported.target, imported.name, new Set())
  );
}

function exportedEventLiteral(
  sources: ScanContext["sources"],
  target: ts.SourceFile,
  name: string,
  seen: Set<ts.SourceFile>,
): string | undefined {
  if (seen.has(target)) {
    return undefined;
  }
  seen.add(target);
  for (const statement of target.statements) {
    if (
      ts.isExportDeclaration(statement) &&
      !statement.isTypeOnly &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      const item = statement.exportClause.elements.find(
        (element) => !element.isTypeOnly && element.name.text === name,
      );
      if (item) {
        const next = localModule(sources, target, statement.moduleSpecifier.text);
        return next && exportedEventLiteral(sources, next, item.propertyName?.text ?? name, seen);
      }
    }
    if (
      !ts.isVariableStatement(statement) ||
      !(statement.declarationList.flags & ts.NodeFlags.Const) ||
      !statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) ||
      statement.modifiers.some(({ kind }) => kind === ts.SyntaxKind.DeclareKeyword)
    ) {
      continue;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== name) {
        continue;
      }
      let value = declaration.initializer;
      while (value && (ts.isAsExpression(value) || ts.isParenthesizedExpression(value))) {
        value = value.expression;
      }
      return value && ts.isStringLiteralLike(value) ? value.text : undefined;
    }
  }
  return undefined;
}

/** Resolve lexical identities only within the supplied project scan. */
function localDeclarations(
  sources: ScanContext["sources"],
): NonNullable<ScanContext["lexicalDeclarations"]> {
  let checker: ts.TypeChecker | undefined;
  return (node) => {
    checker ??= ts
      .createProgram({
        host: {
          fileExists: (path) => sources.has(path),
          getCanonicalFileName: (path) => path,
          getCurrentDirectory: () => "/",
          getDefaultLibFileName: () => "",
          getNewLine: () => "\n",
          getSourceFile: (path) => sources.get(path),
          readFile: (path) => sources.get(path)?.text,
          useCaseSensitiveFileNames: () => true,
          writeFile: () => undefined,
        },
        options: { noLib: true, noResolve: true },
        rootNames: [...sources.keys()],
      })
      .getTypeChecker();
    return checker.getSymbolAtLocation(node)?.declarations;
  };
}

/** An options literal may close over the node, but evaluating it must not publish the node. */
function inertRegistrationOptions(
  node: ts.Expression,
  localRead: (node: ts.Identifier) => boolean = () => false,
): boolean {
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        ts.isPropertyAssignment(property) &&
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
        property.name.text !== "__proto__" &&
        inertRegistrationOptions(property.initializer, localRead),
    );
  }
  return (
    (ts.isIdentifier(node) && localRead(node)) ||
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isStringLiteralLike(node) ||
    ts.isNumericLiteral(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword
  );
}

/** Follow a binding through direct reads. Reject writes, aliases and opaque syntax. */
function directBindingReads(
  context: ScanContext,
  scope: ts.Node,
  binding:
    ts.FunctionDeclaration | ts.ImportSpecifier | ts.ParameterDeclaration | ts.VariableDeclaration,
  allowTypeQueries = false,
): boolean {
  const name = binding.name;
  if (!name || !ts.isIdentifier(name)) {
    return false;
  }
  const unsafe = (node: ts.Node): true | undefined => {
    if (ts.isWithStatement(node) || (ts.isIdentifier(node) && node.text === "eval")) {
      return true;
    }
    if (ts.isIdentifier(node) && node !== name && node.text === name.text) {
      const parent = node.parent;
      if (ts.isShorthandPropertyAssignment(parent)) {
        const literal = parent.parent;
        const call = literal.parent;
        // At a call argument the shorthand is a read. In a destructuring target it is a write.
        if (!ts.isCallExpression(call) || !call.arguments.some((arg) => arg === literal)) {
          return true;
        }
      }
      if (context.lexicalDeclarations(node)?.includes(binding)) {
        const read =
          (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
          (ts.isCallExpression(parent) &&
            (parent.expression === node || parent.arguments.some((arg) => arg === node))) ||
          (ts.isParameter(parent) && parent.initializer === node) ||
          (allowTypeQueries && ts.isTypeQueryNode(parent) && parent.exprName === node);
        if (!read) {
          return true;
        }
      }
    }
    return ts.forEachChild(node, unsafe);
  };
  return !unsafe(scope);
}

function directExport(module: ts.SourceFile | undefined, name: string) {
  const declarations = module?.statements.filter(
    (node): node is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(node) &&
      node.name?.text === name &&
      node.body !== undefined &&
      node.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) === true &&
      !node.modifiers.some(
        ({ kind }) =>
          kind === ts.SyntaxKind.DeclareKeyword ||
          kind === ts.SyntaxKind.DefaultKeyword ||
          kind === ts.SyntaxKind.AsyncKeyword,
      ) &&
      !node.asteriskToken,
  );
  return declarations?.length === 1 ? declarations[0] : undefined;
}

/** Follow one facade of explicit relative re-exports for the canonical action identities. */
function actionValueImport(context: ScanContext, node: ts.Identifier) {
  const imported = localValueImport(context, node);
  if (!imported || context.actionModules.has(imported.target)) {
    return imported;
  }
  let forwarded: { readonly name: string; readonly target: ts.SourceFile } | undefined;
  for (const statement of imported.target.statements) {
    if (
      !ts.isExportDeclaration(statement) ||
      statement.attributes ||
      !statement.exportClause ||
      !ts.isNamedExports(statement.exportClause) ||
      !statement.moduleSpecifier ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !/^\.\.?\//u.test(statement.moduleSpecifier.text)
    ) {
      return undefined;
    }
    for (const item of statement.exportClause.elements) {
      if (item.name.text !== imported.name) {
        continue;
      }
      const target = localModule(context.sources, imported.target, statement.moduleSpecifier.text);
      if (
        forwarded ||
        statement.isTypeOnly ||
        item.isTypeOnly ||
        !target ||
        !context.actionModules.has(target)
      ) {
        return undefined;
      }
      forwarded = { name: item.propertyName?.text ?? item.name.text, target };
    }
  }
  const origin = forwarded && directExport(forwarded.target, forwarded.name);
  return origin &&
    directBindingReads(context, origin.getSourceFile(), origin, true) &&
    directBindingReads(context, node.getSourceFile(), imported.binding, true)
    ? forwarded
    : undefined;
}

/** Ada's action root policy module, which alone wraps the Kit's createActionRoot. */
const ACTION_ROOT_MODULE = "src/ui/actions/actionRoot.ts";
/** The Kit module whose ActionRoot binds, constructs and audits discrete controls. */
const KIT_ACTION_ROOT = "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";

function scanContext(sources: ScanContext["sources"]): ScanContext {
  const module = sources.get(ACTION_ROOT_MODULE);
  return {
    actionModules: new Set(module ? [module] : []),
    factories: new Map(),
    lexicalDeclarations: localDeclarations(sources),
    rootExports: new Set(
      ["adaActions", "createAdaActionRoot"].flatMap((name) => {
        const item = directExport(module, name);
        return item ? [item] : [];
      }),
    ),
    sources,
  };
}

function scanSource(context: ScanContext, path: string, text: string) {
  const source =
    context.sources.get(path) ?? ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const lexicalDeclaration = (node: ts.Expression): ts.Declaration | undefined => {
    const declarations = ts.isIdentifier(node) ? context.lexicalDeclarations(node) : undefined;
    return declarations?.length === 1 ? declarations[0] : undefined;
  };
  const lexicalIdentity = (node: ts.Expression, expected: ts.Declaration): boolean =>
    lexicalDeclaration(node) === expected;
  const exported = new Map<string, ts.FunctionDeclaration>();
  for (const item of context.rootExports) {
    if (item.name) {
      exported.set(item.name.text, item);
    }
  }
  /** The call's callee is Ada's createAdaActionRoot or adaActions, by lexical or import identity. */
  const rootFunction = (callee: ts.Expression): boolean => {
    if (!ts.isIdentifier(callee)) {
      return false;
    }
    const local = exported.get(callee.text);
    if (local && lexicalIdentity(callee, local)) {
      return true;
    }
    const imported = actionValueImport(context, callee);
    const target = imported && exported.get(imported.name);
    return Boolean(target && imported.target === target.getSourceFile());
  };
  const kitActionRootType = (node: ts.EntityName): boolean => {
    const item = ts.isIdentifier(node) ? lexicalDeclaration(node) : undefined;
    if (!item || !ts.isImportSpecifier(item)) {
      return false;
    }
    const statement = item.parent.parent.parent;
    return (
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === KIT_ACTION_ROOT &&
      (item.propertyName?.text ?? item.name.text) === "ActionRoot"
    );
  };
  /** The one type an optional or nullable declaration holds when present. */
  const definite = (type: ts.TypeNode | undefined): ts.TypeNode | undefined => {
    if (!type) {
      return undefined;
    }
    if (ts.isParenthesizedTypeNode(type)) {
      return definite(type.type);
    }
    if (!ts.isUnionTypeNode(type)) {
      return type;
    }
    const present = type.types.filter(
      (member) =>
        member.kind !== ts.SyntaxKind.UndefinedKeyword &&
        !(ts.isLiteralTypeNode(member) && member.literal.kind === ts.SyntaxKind.NullKeyword),
    );
    return present.length === 1 ? definite(present[0]) : undefined;
  };
  // Kit ActionRoot, or ReturnType<typeof createAdaActionRoot | adaActions>. TypeScript checks
  // the value against the declaration, so the declared type identifies a live action root.
  const rootType = (type: ts.TypeNode | undefined): boolean => {
    const value = definite(type);
    if (!value || !ts.isTypeReferenceNode(value)) {
      return false;
    }
    if (kitActionRootType(value.typeName)) {
      return true;
    }
    const query = value.typeArguments?.length === 1 ? value.typeArguments[0] : undefined;
    return Boolean(
      ts.isIdentifier(value.typeName) &&
      value.typeName.text === "ReturnType" &&
      !lexicalDeclaration(value.typeName) &&
      query &&
      ts.isTypeQueryNode(query) &&
      !query.typeArguments &&
      rootFunction(query.exprName as ts.Expression),
    );
  };
  const memberType = (
    type: ts.TypeNode | undefined,
    name: string,
    seen = new Set<ts.Node>(),
  ): ts.TypeNode | undefined => {
    const value = definite(type);
    if (!value || seen.has(value)) {
      return undefined;
    }
    seen.add(value);
    let members: ts.NodeArray<ts.TypeElement> | undefined;
    if (ts.isTypeLiteralNode(value)) {
      members = value.members;
    } else if (
      ts.isTypeReferenceNode(value) &&
      ts.isIdentifier(value.typeName) &&
      !value.typeArguments
    ) {
      const declared = lexicalDeclaration(value.typeName);
      if (
        declared &&
        ts.isInterfaceDeclaration(declared) &&
        !declared.heritageClauses &&
        !declared.typeParameters
      ) {
        members = declared.members;
      } else if (declared && ts.isTypeAliasDeclaration(declared) && !declared.typeParameters) {
        return memberType(declared.type, name, seen);
      }
    }
    const found = members?.filter(
      (member): member is ts.PropertySignature =>
        ts.isPropertySignature(member) &&
        (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)) &&
        member.name.text === name,
    );
    return found?.length === 1 ? found[0]!.type : undefined;
  };
  /** The declared type of an expression, through annotations, const initializers and members. */
  const expressionType = (
    node: ts.Expression,
    seen = new Set<ts.Node>(),
  ): ts.TypeNode | undefined => {
    if (seen.has(node)) {
      return undefined;
    }
    seen.add(node);
    if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)) {
      return expressionType(node.expression, seen);
    }
    if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) {
      return memberType(expressionType(node.expression, seen), node.name.text);
    }
    if (ts.isCallExpression(node) && !node.questionDotToken) {
      const callee = definite(expressionType(node.expression, seen));
      return callee && ts.isFunctionTypeNode(callee) ? callee.type : undefined;
    }
    const declared = ts.isIdentifier(node) ? lexicalDeclaration(node) : undefined;
    if (!declared) {
      return undefined;
    }
    if (ts.isParameter(declared) || ts.isVariableDeclaration(declared)) {
      if (declared.type) {
        return declared.type;
      }
      return ts.isVariableDeclaration(declared) &&
        declared.parent.flags & ts.NodeFlags.Const &&
        declared.initializer
        ? expressionType(declared.initializer, seen)
        : undefined;
    }
    if (
      ts.isBindingElement(declared) &&
      !declared.dotDotDotToken &&
      !declared.initializer &&
      ts.isObjectBindingPattern(declared.parent) &&
      ts.isVariableDeclaration(declared.parent.parent) &&
      declared.parent.parent.parent.flags & ts.NodeFlags.Const
    ) {
      const owner = declared.parent.parent;
      const name = declared.propertyName ?? declared.name;
      const ownerType =
        owner.type ?? (owner.initializer ? expressionType(owner.initializer, seen) : undefined);
      return ts.isIdentifier(name) ? memberType(ownerType, name.text) : undefined;
    }
    return undefined;
  };
  const roots = new Map<ts.Expression, boolean>();
  /** The expression is an Ada action root: a root factory result, an alias or an ActionRoot. */
  const rootValue = (node: ts.Expression): boolean => {
    const known = roots.get(node);
    if (known !== undefined) {
      return known;
    }
    roots.set(node, false);
    let result: boolean;
    if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)) {
      result = rootValue(node.expression);
    } else if (
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      rootFunction(node.expression)
    ) {
      result = true;
    } else {
      const declared = ts.isIdentifier(node) ? lexicalDeclaration(node) : undefined;
      result =
        declared &&
        ts.isVariableDeclaration(declared) &&
        !declared.type &&
        declared.parent.flags & ts.NodeFlags.Const &&
        declared.initializer
          ? rootValue(declared.initializer)
          : rootType(expressionType(node));
    }
    roots.set(node, result);
    return result;
  };
  /** The name of a direct, non-optional call to one of names on an Ada action root. */
  const rootMethod = (call: ts.CallExpression, names: readonly string[]): string | undefined => {
    const callee = call.expression;
    return !call.questionDotToken &&
      ts.isPropertyAccessExpression(callee) &&
      !callee.questionDotToken &&
      names.includes(callee.name.text) &&
      !call.arguments.some(ts.isSpreadElement) &&
      rootValue(callee.expression)
      ? callee.name.text
      : undefined;
  };
  /** root.bind(action, element): the root owns element's click, press and hold. */
  const canonicalBindingCall = (call: ts.CallExpression): boolean =>
    call.arguments.length === 2 && rootMethod(call, ["bind"]) !== undefined;
  /** root.bindView(view): the root owns the element of a Kit view built outside its factories. */
  const viewBindingKey = (call: ts.CallExpression): string | undefined =>
    call.arguments.length === 1 && rootMethod(call, ["bindView"]) !== undefined
      ? `${reference(call.arguments[0]!)}.element`
      : undefined;
  /** Kit control factories on the root bind each returned control element at construction. */
  const ROOT_FACTORY_MEMBERS: Readonly<Record<string, readonly string[]>> = {
    button: ["element"],
    formRow: ["element"],
    hudDisc: ["element"],
    pager: ["next.element", "previous.element"],
  };
  const rootFactory = (call: ts.CallExpression): readonly string[] | undefined => {
    const name =
      call.arguments.length === 1 ? rootMethod(call, Object.keys(ROOT_FACTORY_MEMBERS)) : undefined;
    return name === undefined ? undefined : ROOT_FACTORY_MEMBERS[name];
  };
  const strings = (node: ts.Expression, seen = new Set<string>()): string[] => {
    if (ts.isStringLiteralLike(node)) {
      return [node.text];
    }
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) {
      return strings(node.expression, seen);
    }
    if (ts.isArrayLiteralExpression(node)) {
      return node.elements.flatMap((item) => strings(item, seen));
    }
    if (ts.isIdentifier(node) && !seen.has(node.text)) {
      const declared = declaration(node);
      const value =
        declared && ts.isVariableDeclaration(declared)
          ? (declared.initializer ??
            (ts.isForOfStatement(declared.parent.parent)
              ? declared.parent.parent.expression
              : undefined))
          : undefined;
      if (value) {
        return strings(value, new Set([...seen, node.text]));
      }
    }
    return [];
  };
  const scope = (node: ts.Node): ts.Node => {
    const functionScoped =
      ts.isVariableDeclaration(node) &&
      ts.isVariableDeclarationList(node.parent) &&
      !(node.parent.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let));
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (functionScoped && !ts.isFunctionLike(parent) && !ts.isSourceFile(parent)) {
        continue;
      }
      if (
        ts.isBlock(parent) ||
        ts.isForOfStatement(parent) ||
        ts.isForInStatement(parent) ||
        ts.isForStatement(parent) ||
        ts.isFunctionLike(parent) ||
        ts.isSourceFile(parent)
      ) {
        return parent;
      }
    }
    return source;
  };
  // Keep the first declaration in source order for each name at each scope, as the lexical
  // lookup does when it walks outward. Parameters also match their owning function.
  const declarations: ts.NamedDeclaration[] = [];
  const declarationsByScope = new Map<ts.Node, Map<string, ts.NamedDeclaration>>();
  const declare = (owner: ts.Node, name: string, node: ts.NamedDeclaration): void => {
    let names = declarationsByScope.get(owner);
    if (!names) {
      names = new Map();
      declarationsByScope.set(owner, names);
    }
    if (!names.has(name)) {
      names.set(name, node);
    }
  };
  const index = (node: ts.Node): void => {
    if (
      ts.isImportSpecifier(node) ||
      ts.isImportClause(node) ||
      ts.isNamespaceImport(node) ||
      ts.isClassDeclaration(node) ||
      ts.isClassExpression(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isVariableDeclaration(node) ||
      ts.isBindingElement(node) ||
      ts.isParameter(node) ||
      ts.isFunctionDeclaration(node)
    ) {
      declarations.push(node);
      if (node.name && ts.isIdentifier(node.name)) {
        declare(scope(node), node.name.text, node);
        if (ts.isParameter(node)) {
          declare(node.parent, node.name.text, node);
        }
      }
    }
    ts.forEachChild(node, index);
  };
  index(source);
  const declaration = (node: ts.Identifier): ts.NamedDeclaration | undefined => {
    for (let at: ts.Node | undefined = node; at; at = at.parent) {
      const found = declarationsByScope.get(at)?.get(node.text);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
  const eventNames = (event: ts.Expression): string[] => {
    let node = event;
    while (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) {
      node = node.expression;
    }
    if (ts.isIdentifier(node)) {
      const item = declaration(node);
      if (item && ts.isImportSpecifier(item)) {
        const name = importedEventLiteral(context, node);
        return name === undefined ? [] : [name];
      }
    }
    const lifecycle = phaserLifecycleEvent(context, node);
    return lifecycle === undefined ? strings(event) : [lifecycle];
  };
  const reference = (node: ts.Expression, seen = new Set<ts.Node>()): string => {
    if (
      ts.isAsExpression(node) ||
      ts.isParenthesizedExpression(node) ||
      ts.isNonNullExpression(node)
    ) {
      return reference(node.expression, seen);
    }
    if (ts.isIdentifier(node)) {
      const value = declaration(node);
      if (
        value &&
        !seen.has(value) &&
        ts.isVariableDeclaration(value) &&
        value.initializer &&
        ts.isVariableDeclarationList(value.parent) &&
        value.parent.flags & ts.NodeFlags.Const &&
        (ts.isIdentifier(value.initializer) || ts.isPropertyAccessExpression(value.initializer))
      ) {
        return reference(value.initializer, new Set([...seen, value]));
      }
      return `${value?.pos ?? `external@${scope(node).pos}`}:${node.text}`;
    }
    if (ts.isPropertyAccessExpression(node)) {
      return `${reference(node.expression, seen)}.${node.name.text}`;
    }
    if (ts.isElementAccessExpression(node) && node.argumentExpression) {
      const keys = strings(node.argumentExpression);
      if (keys.length === 1) {
        return `${reference(node.expression, seen)}.${keys[0]}`;
      }
    }
    return `expression:${node.pos}`;
  };
  const phase = (node: ts.Node): ts.Node => {
    for (let at = node.parent; at; at = at.parent) {
      if (ts.isFunctionLike(at)) {
        return at;
      }
    }
    return source;
  };
  const writes = new Set<string>();
  const invalidLifetimes = new Set<string>();
  const constructionLifetimes = new Set<string>();
  const lifecycleCalls: {
    readonly key: string;
    readonly phase: ts.Node;
    readonly site: ts.Node;
  }[] = [];
  const effects = (node: ts.Node): void => {
    let target: ts.Expression | undefined;
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      target = node.left;
    }
    if (ts.isDeleteExpression(node)) {
      target = node.expression;
    }
    if (
      ts.isPostfixUnaryExpression(node) ||
      (ts.isPrefixUnaryExpression(node) &&
        [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator))
    ) {
      target = node.operand;
    }
    if (target) {
      writes.add(reference(target));
      if (ts.isElementAccessExpression(target) && !strings(target.argumentExpression).length) {
        writes.add(reference(target.expression));
      }
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isVariableDeclarationList(node.parent) &&
      !(node.parent.flags & ts.NodeFlags.Const) &&
      (ts.isIdentifier(node.initializer) || ts.isPropertyAccessExpression(node.initializer))
    ) {
      writes.add(reference(node.initializer));
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const key = reference(node.expression);
      if (/\.(dispose|remove)$/.test(key)) {
        lifecycleCalls.push({
          key: key.replace(/\.(dispose|remove)$/, ""),
          phase: phase(node),
          site: node,
        });
      }
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const callee = node.expression;
      if (["dispose", "remove"].includes(callee.name.text)) {
        lifecycleCalls.push({ key: reference(callee.expression), phase: phase(node), site: node });
      }
      if (
        ts.isIdentifier(callee.expression) &&
        ["Object", "Reflect"].includes(callee.expression.text) &&
        ["assign", "defineProperty", "set", "setPrototypeOf"].includes(callee.name.text) &&
        node.arguments[0]
      ) {
        writes.add(reference(node.arguments[0]));
      }
    }
    ts.forEachChild(node, effects);
  };
  effects(source);
  const overlaps = (key: string, changed: string, descendants = false) =>
    key === changed ||
    key.startsWith(`${changed}.`) ||
    (descendants && changed.startsWith(`${key}.`));
  const clean = (key: string, descendants = false, lifetimes = invalidLifetimes): boolean =>
    ![...writes, ...lifetimes].some((changed) => overlaps(key, changed, descendants));
  const origin = (
    node: ts.Expression,
    seen = new Set<ts.Node>(),
  ): ts.NamedDeclaration | undefined => {
    if (!ts.isIdentifier(node)) {
      return undefined;
    }
    const value = declaration(node);
    if (
      value &&
      !seen.has(value) &&
      ts.isVariableDeclaration(value) &&
      value.initializer &&
      ts.isVariableDeclarationList(value.parent) &&
      value.parent.flags & ts.NodeFlags.Const &&
      ts.isIdentifier(value.initializer)
    ) {
      return origin(value.initializer, new Set([...seen, value]));
    }
    return value;
  };
  const stable = (
    node: ts.Expression,
    descendants = false,
    lifetimes = invalidLifetimes,
  ): boolean => {
    if (!clean(reference(node), descendants, lifetimes)) {
      return false;
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      return stable(node.expression, false, lifetimes);
    }
    if (ts.isIdentifier(node)) {
      const alias = declaration(node);
      if (
        alias &&
        ts.isVariableDeclaration(alias) &&
        alias.initializer &&
        ts.isPropertyAccessExpression(alias.initializer) &&
        !stable(alias.initializer, false, lifetimes)
      ) {
        return false;
      }
    }
    const value = origin(node);
    return Boolean(
      value &&
      (ts.isImportSpecifier(value) ||
        ts.isFunctionDeclaration(value) ||
        ts.isParameter(value) ||
        (ts.isVariableDeclaration(value) &&
          ts.isVariableDeclarationList(value.parent) &&
          value.parent.flags & ts.NodeFlags.Const)),
    );
  };
  const carries = (node: ts.Expression, key: string): boolean => {
    if (reference(node) === key) {
      return true;
    }
    if (
      ts.isAsExpression(node) ||
      ts.isParenthesizedExpression(node) ||
      ts.isNonNullExpression(node)
    ) {
      return carries(node.expression, key);
    }
    if (ts.isObjectLiteralExpression(node)) {
      return node.properties.some((property) =>
        ts.isPropertyAssignment(property)
          ? carries(property.initializer, key)
          : ts.isShorthandPropertyAssignment(property)
            ? carries(property.name, key)
            : ts.isSpreadAssignment(property)
              ? carries(property.expression, key)
              : false,
      );
    }
    if (ts.isArrayLiteralExpression(node)) {
      return node.elements.some((element) =>
        ts.isSpreadElement(element) ? carries(element.expression, key) : carries(element, key),
      );
    }
    if (ts.isConditionalExpression(node)) {
      return carries(node.whenTrue, key) || carries(node.whenFalse, key);
    }
    return false;
  };
  const escaped = (key: string): boolean => {
    let found = false;
    const inspect = (node: ts.Node): void => {
      if (
        (ts.isCallExpression(node) || ts.isNewExpression(node)) &&
        node.arguments?.some((argument) => carries(argument, key))
      ) {
        found = true;
      }
      if (ts.isReturnStatement(node) && node.expression && carries(node.expression, key)) {
        found = true;
      }
      if (
        ts.isVariableDeclaration(node) &&
        node.initializer &&
        carries(node.initializer, key) &&
        !(
          ts.isIdentifier(node.name) &&
          ts.isIdentifier(node.initializer) &&
          ts.isVariableDeclarationList(node.parent) &&
          node.parent.flags & ts.NodeFlags.Const
        )
      ) {
        found = true;
      }
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
        carries(node.right, key)
      ) {
        found = true;
      }
      ts.forEachChild(node, inspect);
    };
    inspect(source);
    return found;
  };
  const importedFactories = new Map<string, ReadonlySet<string>>();
  const focusFunctions = new Set<string>();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== "@andornaut/game-kit/runtime/web/ui/dom/focusModality"
    ) {
      continue;
    }
    const imports = statement.importClause?.namedBindings;
    if (imports && ts.isNamedImports(imports)) {
      for (const item of imports.elements) {
        if ((item.propertyName?.text ?? item.name.text) === "focusTarget") {
          focusFunctions.add(reference(item.name));
        }
      }
    }
  }
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !statement.moduleSpecifier.text.startsWith(".")
    ) {
      continue;
    }
    const importedPath = posix.normalize(
      posix.join(posix.dirname(path), statement.moduleSpecifier.text),
    );
    const imports = statement.importClause?.namedBindings;
    if (!imports || !ts.isNamedImports(imports)) {
      continue;
    }
    for (const item of imports.elements) {
      const proof = context.factories.get(
        `${importedPath}#${item.propertyName?.text ?? item.name.text}`,
      );
      if (proof) {
        importedFactories.set(reference(item.name), proof);
      }
    }
  }
  type SynchronousCallable =
    ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;
  const synchronousCallable = (node: SynchronousCallable): boolean =>
    !node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword) &&
    !(!ts.isArrowFunction(node) && node.asteriskToken);
  const immediateWrapperCall = (
    site: ts.Node,
    owner: SynchronousCallable | ts.SourceFile,
  ): boolean => {
    if (!ts.isSourceFile(owner) && (!synchronousCallable(owner) || !owner.body)) {
      return false;
    }
    const body = ts.isSourceFile(owner) ? owner : owner.body!;
    const deferred = (node: ts.Node): boolean =>
      ts.isFunctionLike(node) ||
      ts.isClassLike(node) ||
      ts.isConditionalExpression(node) ||
      ts.isIfStatement(node) ||
      ts.isIterationStatement(node, false) ||
      ts.isSwitchStatement(node) ||
      ts.isTryStatement(node) ||
      ts.isAwaitExpression(node) ||
      ts.isYieldExpression(node) ||
      Boolean(node.flags & ts.NodeFlags.OptionalChain) ||
      (ts.isBinaryExpression(node) &&
        [
          ts.SyntaxKind.AmpersandAmpersandToken,
          ts.SyntaxKind.BarBarToken,
          ts.SyntaxKind.QuestionQuestionToken,
        ].includes(node.operatorToken.kind));
    if (!(ts.isBlock(body) || ts.isSourceFile(body)) && deferred(body)) {
      return false;
    }
    let current = site;
    while (current !== body && current.parent !== body) {
      if (current === owner || deferred(current) || !current.parent) {
        return false;
      }
      current = current.parent;
    }
    if (deferred(current)) {
      return false;
    }
    if (ts.isBlock(body) || ts.isSourceFile(body)) {
      const index = body.statements.findIndex((statement) => statement === current);
      if (
        index < 0 ||
        !(
          ts.isVariableStatement(current) ||
          ts.isExpressionStatement(current) ||
          ts.isReturnStatement(current)
        )
      ) {
        return false;
      }
      let exits = false;
      const inspectExit = (node: ts.Node): void => {
        if (ts.isFunctionLike(node)) {
          return;
        }
        if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) {
          exits = true;
        }
        ts.forEachChild(node, inspectExit);
      };
      for (const statement of body.statements.slice(0, index)) {
        inspectExit(statement);
      }
      if (exits) {
        return false;
      }
    }
    return true;
  };
  const factoryFor = (callee: ts.Identifier): ReadonlySet<string> | undefined => {
    if (!stable(callee)) {
      return undefined;
    }
    const value = origin(callee);
    if (value && ts.isImportSpecifier(value)) {
      return importedFactories.get(reference(callee));
    }
    return value &&
      ts.isFunctionDeclaration(value) &&
      synchronousCallable(value) &&
      value.parent === source &&
      value.name
      ? context.factories.get(`${path}#${value.name.text}`)
      : undefined;
  };
  type BindingProof = { readonly owner: ts.Node; readonly end: number };
  const bound = new Map<string, BindingProof[]>();
  const immediateInvocation = (call: ts.CallExpression): boolean => {
    const owner = phase(call);
    if (ts.isSourceFile(owner)) {
      return immediateWrapperCall(call, owner);
    }
    return (
      (ts.isFunctionDeclaration(owner) ||
        ts.isFunctionExpression(owner) ||
        ts.isArrowFunction(owner) ||
        ts.isMethodDeclaration(owner)) &&
      immediateWrapperCall(call, owner)
    );
  };
  const createsButton = (call: ts.CallExpression): boolean => {
    const callee = call.expression;
    return (
      (ts.isIdentifier(callee) && callee.text === "createButton") ||
      (ts.isPropertyAccessExpression(callee) && callee.name.text === "createButton") ||
      (ts.isPropertyAccessExpression(callee) &&
        callee.name.text === "createElement" &&
        call.arguments[0] !== undefined &&
        strings(call.arguments[0]).includes("button"))
    );
  };
  const stagedMetadata = (node: ts.Identifier): boolean => {
    const access = node.parent;
    if (!ts.isPropertyAccessExpression(access) || access.expression !== node) {
      return false;
    }
    const name = access.name.text;
    const field = name === "dataset" ? access.parent : access;
    const assignment = field.parent;
    return (
      ts.isBinaryExpression(assignment) &&
      assignment.left === field &&
      ts.isExpressionStatement(assignment.parent) &&
      assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ((name === "dataset" &&
        ts.isPropertyAccessExpression(field) &&
        field.expression === access &&
        field.name.text === "action" &&
        ts.isStringLiteralLike(assignment.right)) ||
        (["type", "className", "title"].includes(name) &&
          ts.isStringLiteralLike(assignment.right)) ||
        (["hidden", "disabled"].includes(name) &&
          (assignment.right.kind === ts.SyntaxKind.TrueKeyword ||
            assignment.right.kind === ts.SyntaxKind.FalseKeyword)))
    );
  };
  // Any opaque use of the fresh node may publish it, even on a path which throws.
  const privateUntilBinding = (
    control: ts.VariableDeclaration | ts.ParameterDeclaration,
    target: ts.Expression,
    call: ts.CallExpression,
  ): boolean => {
    if (!ts.isIdentifier(control.name)) {
      return false;
    }
    const owner = phase(call);
    const options = canonicalBindingCall(call) ? call.arguments[0] : undefined;
    const inert = options && inertRegistrationOptions(options) ? options : undefined;
    const name = control.name.text;
    const mentionsBeforeBind = (node: ts.Node, hoisted = false): boolean => {
      if (node === target || node === inert || node === control.name) {
        return false;
      }
      // A declaration below the call can still be invoked before it.
      const mayRunEarly = hoisted || (node !== owner && ts.isFunctionDeclaration(node));
      if (!mayRunEarly && node.pos >= call.end) {
        return false;
      }
      if (
        ts.isIdentifier(node) &&
        node.text === name &&
        (lexicalIdentity(node, control) ||
          (ts.isShorthandPropertyAssignment(node.parent) && declaration(node) === control))
      ) {
        return !stagedMetadata(node);
      }
      return (
        ts.forEachChild(node, (child) => mentionsBeforeBind(child, mayRunEarly) || undefined) ===
        true
      );
    };
    return !mentionsBeforeBind(owner);
  };
  const trackedRegistration = (call: ts.CallExpression): boolean =>
    ts.isExpressionStatement(call.parent) ||
    (ts.isVariableDeclaration(call.parent) &&
      ts.isIdentifier(call.parent.name) &&
      call.parent.initializer === call);
  const addBinding = (key: string, call: ts.CallExpression, target?: ts.Expression): void => {
    if (!immediateInvocation(call)) {
      return;
    }
    let subject = target;
    while (
      subject &&
      (ts.isAsExpression(subject) ||
        ts.isParenthesizedExpression(subject) ||
        ts.isNonNullExpression(subject))
    ) {
      subject = subject.expression;
    }
    const control = subject && origin(subject);
    if (
      control &&
      ts.isVariableDeclaration(control) &&
      control.initializer &&
      ts.isCallExpression(control.initializer) &&
      createsButton(control.initializer) &&
      (!trackedRegistration(call) ||
        call.pos < control.end ||
        !privateUntilBinding(control, target!, call))
    ) {
      return;
    }
    const proofs = bound.get(key) ?? [];
    proofs.push({ end: call.end, owner: phase(call) });
    bound.set(key, proofs);
  };
  const wrappers = new Map<ts.Declaration, Set<number>>();
  const lexicalValue = (node: ts.Expression): ts.Declaration | undefined => {
    let value = lexicalDeclaration(node);
    const visited = new Set<ts.Declaration>();
    while (
      value &&
      !visited.has(value) &&
      ts.isVariableDeclaration(value) &&
      ts.isVariableDeclarationList(value.parent) &&
      value.parent.flags & ts.NodeFlags.Const &&
      value.initializer &&
      ts.isIdentifier(value.initializer)
    ) {
      visited.add(value);
      value = lexicalDeclaration(value.initializer);
    }
    return value;
  };
  const wrapperPorts = (callee: ts.Expression): ReadonlySet<number> | undefined => {
    const value = ts.isIdentifier(callee) && stable(callee) ? lexicalValue(callee) : undefined;
    return value && wrappers.get(value);
  };
  const collectBindings = (node: ts.Node): void => {
    const viewKey = ts.isCallExpression(node) ? viewBindingKey(node) : undefined;
    if (viewKey !== undefined) {
      addBinding(viewKey, node as ts.CallExpression);
    }
    if (ts.isCallExpression(node) && canonicalBindingCall(node) && node.arguments[1]) {
      addBinding(reference(node.arguments[1]), node, node.arguments[1]);
      for (let owner: ts.Node | undefined = node.parent; owner; owner = owner.parent) {
        if (
          !ts.isArrowFunction(owner) &&
          !ts.isFunctionExpression(owner) &&
          !ts.isFunctionDeclaration(owner)
        ) {
          continue;
        }
        if (!immediateWrapperCall(node, owner)) {
          break;
        }
        const position = owner.parameters.findIndex(
          (parameter) =>
            ts.isIdentifier(parameter.name) &&
            ts.isIdentifier(node.arguments[1]!) &&
            lexicalIdentity(node.arguments[1]!, parameter),
        );
        const name = ts.isFunctionDeclaration(owner)
          ? owner.name
          : ts.isVariableDeclaration(owner.parent)
            ? owner.parent.name
            : undefined;
        const declaration = name && ts.isIdentifier(name) ? lexicalDeclaration(name) : undefined;
        if (
          position >= 0 &&
          declaration &&
          name &&
          ts.isIdentifier(name) &&
          stable(name) &&
          stable(node.arguments[1]!) &&
          privateUntilBinding(owner.parameters[position]!, node.arguments[1]!, node) &&
          (owner.body === node ||
            (owner.body &&
              ts.isBlock(owner.body) &&
              owner.body.statements.at(-1) === node.parent &&
              (ts.isExpressionStatement(node.parent) || ts.isReturnStatement(node.parent))))
        ) {
          const ports = wrappers.get(declaration) ?? new Set<number>();
          ports.add(position);
          wrappers.set(declaration, ports);
        }
        break;
      }
    }
    ts.forEachChild(node, collectBindings);
  };
  collectBindings(source);
  const collectWrapperCalls = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      for (const position of wrapperPorts(node.expression) ?? []) {
        const argument = node.arguments[position];
        if (argument) {
          addBinding(reference(argument), node, argument);
        }
      }
    }
    ts.forEachChild(node, collectWrapperCalls);
  };
  collectWrapperCalls(source);
  const bindingControls = new Map<string, string[]>();
  const bindingOwners = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    ) {
      const call = node.initializer;
      const positions = canonicalBindingCall(call)
        ? [1]
        : [...(wrapperPorts(call.expression) ?? [])];
      bindingControls.set(
        reference(node.name),
        positions.flatMap((position) =>
          call.arguments[position] ? [reference(call.arguments[position]!)] : [],
        ),
      );
    }
    ts.forEachChild(node, bindingOwners);
  };
  bindingOwners(source);
  for (const [entry, controls] of bindingControls) {
    if (controls.length && escaped(entry)) {
      invalidLifetimes.add(entry);
      constructionLifetimes.add(entry);
      for (const control of controls) {
        invalidLifetimes.add(control);
        constructionLifetimes.add(control);
      }
    }
  }
  const callers = new Map<ts.Node, Set<ts.Node>>();
  const storedWithoutInvocation = (call: ts.CallExpression): boolean => {
    if (!ts.isPropertyAccessExpression(call.expression)) {
      return false;
    }
    const callee = call.expression;
    const value = origin(callee.expression);
    if (
      !value ||
      !ts.isVariableDeclaration(value) ||
      !value.initializer ||
      !stable(callee.expression) ||
      !clean(`${reference(callee.expression)}.${callee.name.text}`, true)
    ) {
      return false;
    }
    if (
      ts.isNewExpression(value.initializer) &&
      ts.isIdentifier(value.initializer.expression) &&
      ["Map", "WeakMap"].includes(value.initializer.expression.text) &&
      !declaration(value.initializer.expression) &&
      callee.name.text === "set"
    ) {
      return true;
    }
    return (
      ts.isArrayLiteralExpression(value.initializer) &&
      ["push", "unshift"].includes(callee.name.text)
    );
  };
  const callbackValue = (expression: ts.Expression, parent: ts.Node): void => {
    if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) {
      callbackValue(expression.expression, parent);
      return;
    }
    const value = origin(expression);
    const fn =
      ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)
        ? expression
        : value && ts.isFunctionDeclaration(value)
          ? value
          : value &&
              ts.isVariableDeclaration(value) &&
              value.initializer &&
              (ts.isArrowFunction(value.initializer) || ts.isFunctionExpression(value.initializer))
            ? value.initializer
            : undefined;
    if (fn) {
      const parents = callers.get(fn) ?? new Set<ts.Node>();
      parents.add(parent);
      callers.set(fn, parents);
    }
    const key = reference(expression);
    if (/\.(dispose|remove)$/.test(key)) {
      lifecycleCalls.push({
        key: key.replace(/\.(dispose|remove)$/, ""),
        phase: parent,
        site: expression,
      });
    }
    if (ts.isObjectLiteralExpression(expression)) {
      for (const property of expression.properties) {
        if (ts.isPropertyAssignment(property)) {
          callbackValue(property.initializer, parent);
        }
        if (ts.isShorthandPropertyAssignment(property)) {
          callbackValue(property.name, parent);
        }
      }
    }
    if (ts.isArrayLiteralExpression(expression)) {
      for (const element of expression.elements) {
        callbackValue(element, parent);
      }
    }
  };
  const localCalls = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      callbackValue(node.expression, phase(node));
      if (!storedWithoutInvocation(node)) {
        for (const argument of node.arguments) {
          callbackValue(argument, phase(node));
        }
      }
    }
    ts.forEachChild(node, localCalls);
  };
  localCalls(source);
  const reaches = (from: ts.Node, to: ts.Node, seen = new Set<ts.Node>()): boolean => {
    if (from === to) {
      return true;
    }
    if (seen.has(from)) {
      return false;
    }
    return [...(callers.get(from) ?? [])].some((parent) =>
      reaches(parent, to, new Set([...seen, from])),
    );
  };
  // A direct catch that only cleans up and rethrows cannot reach a later publication site.
  const failureCleanup = (site: ts.Node, localCleanup?: ts.VariableDeclaration): boolean => {
    const call = ts.isCallExpression(site)
      ? site
      : ts.isCallExpression(site.parent) && site.parent.expression === site
        ? site.parent
        : undefined;
    const statement = call?.parent;
    const block = statement?.parent;
    const clause = block?.parent;
    const attempt = clause?.parent;
    if (
      !statement ||
      !ts.isExpressionStatement(statement) ||
      !block ||
      !ts.isBlock(block) ||
      !clause ||
      !ts.isCatchClause(clause) ||
      !attempt ||
      !ts.isTryStatement(attempt) ||
      attempt.finallyBlock ||
      !ts.isBlock(attempt.parent) ||
      attempt.parent.parent !== phase(site)
    ) {
      return false;
    }
    const rethrow = block.statements.at(-1);
    return Boolean(
      clause.variableDeclaration &&
      rethrow &&
      ts.isThrowStatement(rethrow) &&
      rethrow.expression &&
      lexicalIdentity(rethrow.expression, clause.variableDeclaration) &&
      block.statements.slice(0, -1).every((step) => {
        if (
          localCleanup &&
          ts.isExpressionStatement(step) &&
          ts.isCallExpression(step.expression) &&
          !step.expression.questionDotToken &&
          !step.expression.arguments.length &&
          lexicalIdentity(step.expression.expression, localCleanup)
        ) {
          return true;
        }
        return (
          ts.isExpressionStatement(step) &&
          ts.isCallExpression(step.expression) &&
          !step.expression.questionDotToken &&
          ts.isPropertyAccessExpression(step.expression.expression) &&
          !step.expression.expression.questionDotToken &&
          ts.isIdentifier(step.expression.expression.expression) &&
          lexicalDeclaration(step.expression.expression.expression) &&
          ["dispose", "remove"].includes(step.expression.expression.name.text) &&
          step.expression.arguments.length === 0
        );
      }),
    );
  };
  for (const call of lifecycleCalls) {
    const position = /^(-?\d+):/.exec(call.key)?.[1];
    const owner =
      position === undefined
        ? undefined
        : declarations.find((value) => value.pos === Number(position));
    if (!owner || reaches(call.phase, phase(owner))) {
      for (const key of [call.key, ...(bindingControls.get(call.key) ?? [])]) {
        invalidLifetimes.add(key);
        if (!failureCleanup(call.site)) {
          constructionLifetimes.add(key);
        }
      }
    }
  }
  const hasBinding = (
    node: ts.Expression,
    construction = false,
    owner = phase(node),
    position = node.pos,
  ): boolean =>
    stable(node) &&
    (bound.get(reference(node)) ?? []).some(
      (proof) => proof.owner === owner && (construction || proof.end <= position),
    );
  const immediateButtonRegistration = (
    metadata: ts.BinaryExpression,
    target: ts.Expression,
  ): boolean => {
    if (
      !ts.isIdentifier(target) ||
      !ts.isExpressionStatement(metadata.parent) ||
      !ts.isBlock(metadata.parent.parent) ||
      !hasBinding(target, true)
    ) {
      return false;
    }
    const declarations = context.lexicalDeclarations(target);
    const fresh = declarations?.length === 1 ? declarations[0] : undefined;
    if (
      !fresh ||
      !ts.isVariableDeclaration(fresh) ||
      !ts.isVariableDeclarationList(fresh.parent) ||
      !fresh.initializer
    ) {
      return false;
    }
    const { initializer, parent: list } = fresh;
    const creation = list.parent;
    const block = metadata.parent.parent;
    if (
      !ts.isVariableStatement(creation) ||
      creation.parent !== block ||
      !(list.flags & ts.NodeFlags.Const) ||
      list.declarations.length !== 1 ||
      !ts.isCallExpression(initializer) ||
      initializer.questionDotToken ||
      initializer.arguments.length !== 1 ||
      !ts.isStringLiteralLike(initializer.arguments[0]!) ||
      initializer.arguments[0]!.text !== "button" ||
      !ts.isPropertyAccessExpression(initializer.expression) ||
      initializer.expression.questionDotToken ||
      initializer.expression.name.text !== "createElement" ||
      !ts.isIdentifier(initializer.expression.expression) ||
      initializer.expression.expression.text !== "document" ||
      context.lexicalDeclarations(initializer.expression.expression)?.length
    ) {
      return false;
    }
    const ownNode = (node: ts.Expression): boolean => lexicalIdentity(node, fresh);
    const isMetadata = (statement: ts.Statement): boolean => {
      if (!ts.isExpressionStatement(statement)) {
        return false;
      }
      const node = statement.expression;
      if (
        !ts.isBinaryExpression(node) ||
        node.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
        !ts.isPropertyAccessExpression(node.left) ||
        node.left.questionDotToken ||
        !ts.isStringLiteralLike(node.right)
      ) {
        return false;
      }
      const { expression, name } = node.left;
      return (
        (name.text === "type" && node.right.text === "button" && ownNode(expression)) ||
        (name.text === "action" &&
          ts.isPropertyAccessExpression(expression) &&
          !expression.questionDotToken &&
          expression.name.text === "dataset" &&
          ownNode(expression.expression))
      );
    };
    const following = block.statements.slice(block.statements.indexOf(creation) + 1);
    const code = following.findIndex((statement) => !isMetadata(statement));
    if (code < 0 || !following.slice(0, code).includes(metadata.parent)) {
      return false;
    }
    const next = following[code]!;
    const call = ts.isExpressionStatement(next)
      ? next.expression
      : ts.isVariableStatement(next) &&
          next.declarationList.flags & ts.NodeFlags.Const &&
          next.declarationList.declarations.length === 1 &&
          ts.isIdentifier(next.declarationList.declarations[0]!.name)
        ? next.declarationList.declarations[0]!.initializer
        : undefined;
    if (
      !call ||
      !ts.isCallExpression(call) ||
      call.questionDotToken ||
      call.arguments.length !== 2 ||
      !ownNode(call.arguments[1]!) ||
      !ts.isObjectLiteralExpression(call.arguments[0]!) ||
      !inertRegistrationOptions(call.arguments[0]!) ||
      !immediateInvocation(call)
    ) {
      return false;
    }
    return canonicalBindingCall(call);
  };
  const inheritFactoryBindings = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression)
    ) {
      const factory = factoryFor(node.initializer.expression);
      if (factory && ts.isIdentifier(node.name)) {
        for (const member of factory) {
          addBinding(`${reference(node.name)}${member ? `.${member}` : ""}`, node.initializer);
        }
      }
      if (factory && ts.isObjectBindingPattern(node.name)) {
        for (const element of node.name.elements) {
          if (
            ts.isIdentifier(element.name) &&
            factory.has(element.propertyName?.getText(source) ?? element.name.text)
          ) {
            addBinding(reference(element.name), node.initializer);
          }
        }
      }
    }
    ts.forEachChild(node, inheritFactoryBindings);
  };
  inheritFactoryBindings(source);
  // A root factory binds each control element before it returns the control.
  const rootControls = new Map<string, ts.VariableDeclaration>();
  const collectRootControls = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isVariableDeclarationList(node.parent) &&
      node.parent.flags & ts.NodeFlags.Const
    ) {
      for (const member of rootFactory(node.initializer) ?? []) {
        const key = `${reference(node.name)}.${member}`;
        rootControls.set(key, node);
        addBinding(key, node.initializer);
      }
    }
    ts.forEachChild(node, collectRootControls);
  };
  collectRootControls(source);
  /** Follow const aliases, through casts, to the member path of a root control. */
  const controlKey = (node: ts.Expression, seen = new Set<ts.Node>()): string => {
    let value = node;
    while (
      ts.isAsExpression(value) ||
      ts.isParenthesizedExpression(value) ||
      ts.isNonNullExpression(value)
    ) {
      value = value.expression;
    }
    const declared = ts.isIdentifier(value) ? declaration(value) : undefined;
    let initializer =
      declared &&
      !seen.has(declared) &&
      ts.isVariableDeclaration(declared) &&
      ts.isVariableDeclarationList(declared.parent) &&
      declared.parent.flags & ts.NodeFlags.Const
        ? declared.initializer
        : undefined;
    while (
      initializer &&
      (ts.isAsExpression(initializer) ||
        ts.isParenthesizedExpression(initializer) ||
        ts.isNonNullExpression(initializer))
    ) {
      initializer = initializer.expression;
    }
    if (
      declared &&
      initializer &&
      (ts.isIdentifier(initializer) || ts.isPropertyAccessExpression(initializer))
    ) {
      return controlKey(initializer, new Set([...seen, declared]));
    }
    return reference(value);
  };
  // The element stays bound for the control's life, so its metadata may be written anywhere
  // the const control is in scope after construction. Runtime assertBound covers disposal.
  const rootElement = (target: ts.Expression, site: ts.Node): boolean => {
    const key = controlKey(target);
    const control = rootControls.get(key);
    if (!control || !clean(key, false, writesOnly)) {
      return false;
    }
    const lifetime = scope(control);
    return (
      site.pos >= lifetime.pos &&
      site.end <= lifetime.end &&
      (phase(site) !== phase(control) || site.pos >= control.end)
    );
  };
  // A constructor may configure a detached native subtree before binding its root.
  const freshElement = (node: ts.Expression): boolean =>
    ts.isCallExpression(node) &&
    !node.questionDotToken &&
    node.arguments.length === 1 &&
    ts.isStringLiteralLike(node.arguments[0]!) &&
    ["button", "div", "span"].includes(node.arguments[0]!.text) &&
    ts.isPropertyAccessExpression(node.expression) &&
    !node.expression.questionDotToken &&
    node.expression.name.text === "createElement" &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "document" &&
    !context.lexicalDeclarations(node.expression.expression)?.length;

  const singleLocal = (statement: ts.Node): ts.VariableDeclaration | undefined =>
    ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1
      ? statement.declarationList.declarations[0]
      : undefined;
  const isConst = (node: ts.VariableDeclaration): boolean =>
    ts.isVariableDeclarationList(node.parent) && Boolean(node.parent.flags & ts.NodeFlags.Const);

  const capturedRegistrar = (expression: ts.Expression, control: ts.VariableDeclaration) => {
    if (
      !ts.isArrowFunction(expression) ||
      !synchronousCallable(expression) ||
      expression.parameters.length
    ) {
      return false;
    }
    const body = expression.body;
    const tail = ts.isBlock(body) ? body.statements.at(-1) : undefined;
    const call = ts.isBlock(body)
      ? tail && ts.isReturnStatement(tail)
        ? tail.expression
        : undefined
      : body;
    return Boolean(
      call &&
      ts.isCallExpression(call) &&
      canonicalBindingCall(call) &&
      call.arguments.length === 2 &&
      ts.isObjectLiteralExpression(call.arguments[0]!) &&
      lexicalIdentity(call.arguments[1]!, control) &&
      inertRegistrationOptions(call.arguments[0]!, (node) => Boolean(lexicalDeclaration(node))) &&
      (!ts.isBlock(body) ||
        body.statements.slice(0, -1).every((statement) => {
          const local = singleLocal(statement);
          return Boolean(
            local &&
            isConst(local) &&
            ts.isIdentifier(local.name) &&
            local.initializer &&
            ts.isIdentifier(local.initializer) &&
            lexicalDeclaration(local.initializer),
          );
        })),
    );
  };

  const privateDomEdit = (statement: ts.Statement, privateNodes: ReadonlySet<ts.Declaration>) => {
    if (!ts.isExpressionStatement(statement)) {
      return false;
    }
    const owns = (node: ts.Expression) => {
      const value = lexicalDeclaration(node);
      return value !== undefined && privateNodes.has(value);
    };
    const expression = statement.expression;
    if (ts.isCallExpression(expression) && !expression.questionDotToken) {
      const method = expression.expression;
      return (
        ts.isPropertyAccessExpression(method) &&
        !method.questionDotToken &&
        owns(method.expression) &&
        ((method.name.text === "append" && expression.arguments.every(owns)) ||
          (method.name.text === "setAttribute" &&
            expression.arguments.length === 2 &&
            expression.arguments.every(ts.isStringLiteralLike) &&
            !/^on/i.test((expression.arguments[0] as ts.StringLiteralLike).text)))
      );
    }
    if (
      !ts.isBinaryExpression(expression) ||
      expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
      !ts.isPropertyAccessExpression(expression.left)
    ) {
      return false;
    }
    const { left, right } = expression;
    return (
      (owns(left.expression) &&
        ((["type", "className"].includes(left.name.text) && ts.isStringLiteralLike(right)) ||
          (left.name.text === "hidden" &&
            [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(right.kind)))) ||
      (left.name.text === "action" &&
        ts.isStringLiteralLike(right) &&
        ts.isPropertyAccessExpression(left.expression) &&
        left.expression.name.text === "dataset" &&
        owns(left.expression.expression))
    );
  };

  // A method on the directly returned object cannot execute during construction.
  const returnedMethod = (site: ts.Node, owner: ts.Node): boolean => {
    const method = phase(site);
    const property = method.parent;
    const object = ts.isMethodDeclaration(method)
      ? property
      : (ts.isArrowFunction(method) || ts.isFunctionExpression(method)) &&
          ts.isPropertyAssignment(property) &&
          property.initializer === method
        ? property.parent
        : undefined;
    return Boolean(
      object &&
      ts.isObjectLiteralExpression(object) &&
      ts.isReturnStatement(object.parent) &&
      phase(object.parent) === owner,
    );
  };

  const capturedProofs = new Map<ts.VariableDeclaration, number>();
  const proveCapturedConstruction = (control: ts.VariableDeclaration): number => {
    const creation = control.parent.parent;
    const block = creation.parent;
    if (
      !isConst(control) ||
      !ts.isIdentifier(control.name) ||
      !control.initializer ||
      singleLocal(creation) !== control ||
      !ts.isVariableStatement(creation) ||
      !ts.isBlock(block) ||
      !ts.isFunctionLike(block.parent)
    ) {
      return -1;
    }
    if (!freshElement(control.initializer) || !stable(control.name, false, constructionLifetimes)) {
      return -1;
    }
    const privateNodes = new Set<ts.Declaration>([control]);
    let registrar: ts.VariableDeclaration | undefined;
    const invokes = (node: ts.Node): node is ts.CallExpression =>
      Boolean(
        registrar &&
        ts.isCallExpression(node) &&
        !node.questionDotToken &&
        node.arguments.length === 0 &&
        lexicalIdentity(node.expression, registrar),
      );
    for (const statement of block.statements.slice(block.statements.indexOf(creation) + 1)) {
      const local = singleLocal(statement);
      if (!local?.initializer || !ts.isIdentifier(local.name)) {
        if (!privateDomEdit(statement, privateNodes)) {
          return -1;
        }
        continue;
      }
      const value = local.initializer;
      if (invokes(value)) {
        const owner = phase(value);
        const reads = (node: ts.Identifier, expected: ts.VariableDeclaration): boolean =>
          lexicalIdentity(node, expected) ||
          (ts.isShorthandPropertyAssignment(node.parent) && declaration(node) === expected);
        const unsafe = (node: ts.Node): true | undefined => {
          if (ts.isIdentifier(node) && node !== local.name && reads(node, local)) {
            const access = node.parent;
            const use = access.parent;
            const dispose =
              ts.isPropertyAccessExpression(access) &&
              access.expression === node &&
              access.name.text === "dispose" &&
              !access.questionDotToken &&
              ts.isCallExpression(use) &&
              use.expression === access &&
              !use.questionDotToken &&
              use.arguments.length === 0;
            const replace =
              ts.isBinaryExpression(access) &&
              access.left === node &&
              access.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
              invokes(access.right);
            return (!dispose && !replace) || (!returnedMethod(node, owner) && !failureCleanup(use))
              ? true
              : undefined;
          }
          if (
            ts.isIdentifier(node) &&
            registrar &&
            node !== registrar.name &&
            reads(node, registrar) &&
            (!invokes(node.parent) ||
              node.parent.expression !== node ||
              (node.parent !== value && !returnedMethod(node, owner)))
          ) {
            return true;
          }
          return ts.forEachChild(node, unsafe);
        };
        if (!immediateInvocation(value) || unsafe(block)) {
          return -1;
        }
        return value.end;
      }
      if (isConst(local) && freshElement(value)) {
        privateNodes.add(local);
      } else if (!registrar && isConst(local) && capturedRegistrar(value, control)) {
        registrar = local;
      } else if (
        !inertRegistrationOptions(value) ||
        ts.isFunctionLike(value) ||
        ts.isObjectLiteralExpression(value)
      ) {
        return -1;
      }
    }
    return -1;
  };
  const capturedEnd = (control: ts.VariableDeclaration) => {
    let end = capturedProofs.get(control);
    if (end === undefined) {
      end = proveCapturedConstruction(control);
      capturedProofs.set(control, end);
    }
    return end;
  };
  const capturedConstruction = (node: ts.Expression, metadata?: ts.BinaryExpression): boolean => {
    const control = lexicalDeclaration(node);
    if (!control || !ts.isVariableDeclaration(control) || phase(node) !== phase(control)) {
      return false;
    }
    const end = capturedEnd(control);
    return end >= 0 && (!metadata || metadata.end <= end);
  };

  const kitDomImport = (name: string, module: string, callee: ts.Expression): boolean => {
    const item = lexicalDeclaration(callee);
    if (!item || !ts.isImportSpecifier(item) || item.isTypeOnly || item.parent.parent.isTypeOnly) {
      return false;
    }
    const statement = item.parent.parent.parent;
    return (
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === `@andornaut/game-kit/runtime/web/ui/dom/${module}` &&
      (item.propertyName?.text ?? item.name.text) === name
    );
  };
  /**
   * A Kit control held in a const that the same function binds with its action root's bindView,
   * which owns the view's element as a root factory's would.
   */
  const boundView = (call: ts.CallExpression): boolean => {
    const holder = call.parent;
    if (
      !ts.isVariableDeclaration(holder) ||
      holder.initializer !== call ||
      !ts.isIdentifier(holder.name) ||
      !(holder.parent.flags & ts.NodeFlags.Const)
    ) {
      return false;
    }
    let body: ts.Node = source;
    for (let parent: ts.Node | undefined = holder.parent; parent; parent = parent.parent) {
      if (ts.isFunctionLike(parent)) {
        body = parent;
        break;
      }
    }
    let found = false;
    const search = (node: ts.Node): void => {
      if (
        !found &&
        ts.isCallExpression(node) &&
        node.arguments.length === 1 &&
        ts.isIdentifier(node.arguments[0]!) &&
        rootMethod(node, ["bindView"]) !== undefined &&
        lexicalDeclaration(node.arguments[0]) === holder
      ) {
        found = true;
      }
      if (!found) {
        ts.forEachChild(node, search);
      }
    };
    search(body);
    return found;
  };
  const dot = (
    node: ts.Expression | undefined,
    name: string,
  ): node is ts.PropertyAccessExpression =>
    Boolean(
      node &&
      ts.isPropertyAccessExpression(node) &&
      !node.questionDotToken &&
      node.name.text === name,
    );
  const literal = (node: ts.Expression | undefined, value: string) =>
    Boolean(node && ts.isStringLiteral(node) && node.text === value);
  const namedProperty = (object: ts.ObjectLiteralExpression, name: string) =>
    object.properties.find(
      (property) => property.name && ts.isIdentifier(property.name) && property.name.text === name,
    );
  const writesOnly = new Set<string>();
  const unwritten = (node: ts.Expression) => clean(reference(node), false, writesOnly);
  const domHost = (node: ts.Expression) => {
    const owner = lexicalDeclaration(node);
    const type = owner && ts.isParameter(owner) ? owner.type : undefined;
    return Boolean(
      type &&
      ts.isTypeReferenceNode(type) &&
      ts.isIdentifier(type.typeName) &&
      type.typeName.text === "HTMLElement" &&
      !context.lexicalDeclarations(type.typeName)?.length,
    );
  };
  const nativeDocument = (node: ts.Expression) => {
    const local = lexicalDeclaration(node);
    if (
      local &&
      ts.isVariableDeclaration(local) &&
      isConst(local) &&
      dot(local.initializer, "ownerDocument")
    ) {
      return domHost(local.initializer.expression) && unwritten(local.initializer);
    }
    return ts.isIdentifier(node) && node.text === "document" && !local;
  };
  const createsNative = (node: ts.Expression | undefined, tag: string) =>
    Boolean(
      node &&
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      dot(node.expression, "createElement") &&
      nativeDocument(node.expression.expression) &&
      unwritten(node.expression) &&
      node.arguments.length === 1 &&
      literal(node.arguments[0], tag),
    );

  // A retained component may write metadata in its own update callback if the same
  // lifetime guard closes every path that disposes the associated factory.
  const retainedMemberUpdate = (
    node: ts.Expression,
    alias: ts.VariableDeclaration,
    factory: ts.VariableDeclaration,
  ): boolean => {
    const update = phase(node);
    const owner = phase(alias);
    if (
      !ts.isArrowFunction(update) ||
      !synchronousCallable(update) ||
      !ts.isBlock(update.body) ||
      !ts.isVariableDeclaration(update.parent) ||
      !isConst(update.parent) ||
      (!ts.isFunctionDeclaration(owner) && !ts.isMethodDeclaration(owner)) ||
      !synchronousCallable(owner) ||
      !owner.body ||
      update.parent.parent.parent.parent !== owner.body
    ) {
      return false;
    }
    const local = update.parent;
    const guard = update.body.statements[0];
    if (
      !guard ||
      !ts.isIfStatement(guard) ||
      guard.elseStatement ||
      !ts.isBlock(guard.thenStatement) ||
      guard.thenStatement.statements.length !== 1 ||
      !ts.isReturnStatement(guard.thenStatement.statements[0]!) ||
      guard.thenStatement.statements[0]!.expression
    ) {
      return false;
    }
    const slot = lexicalDeclaration(guard.expression);
    if (
      !slot ||
      !ts.isVariableDeclaration(slot) ||
      !(slot.parent.flags & ts.NodeFlags.Let) ||
      slot.initializer?.kind !== ts.SyntaxKind.FalseKeyword ||
      slot.parent.parent.parent !== owner.body ||
      slot.end > alias.pos
    ) {
      return false;
    }
    const publication = owner.body.statements.at(-1);
    if (
      !publication ||
      !ts.isReturnStatement(publication) ||
      !publication.expression ||
      !ts.isObjectLiteralExpression(publication.expression) ||
      publication.expression.properties.length !== 4
    ) {
      return false;
    }
    const view = publication.expression;
    const updatePort = namedProperty(view, "update");
    const disposePort = namedProperty(view, "dispose");
    if (
      !updatePort ||
      !ts.isShorthandPropertyAssignment(updatePort) ||
      declaration(updatePort.name) !== local ||
      !disposePort ||
      !namedProperty(view, "element") ||
      !namedProperty(view, "slots")
    ) {
      return false;
    }
    const namedDisposer = ts.isShorthandPropertyAssignment(disposePort)
      ? declaration(disposePort.name)
      : undefined;
    const dispose = ts.isMethodDeclaration(disposePort)
      ? disposePort
      : namedDisposer &&
          ts.isVariableDeclaration(namedDisposer) &&
          isConst(namedDisposer) &&
          namedDisposer.initializer &&
          ts.isArrowFunction(namedDisposer.initializer)
        ? namedDisposer.initializer
        : undefined;
    if (
      !dispose ||
      !synchronousCallable(dispose) ||
      dispose.parameters.length ||
      !dispose.body ||
      !ts.isBlock(dispose.body)
    ) {
      return false;
    }
    const matches = (site: ts.Identifier, target: ts.Declaration) =>
      (ts.isShorthandPropertyAssignment(site.parent)
        ? declaration(site)
        : lexicalDeclaration(site)) === target;
    const rollsBack = (call: ts.CallExpression): boolean => {
      const step = call.parent;
      const body = step.parent;
      const clause = body.parent;
      const attempt = clause.parent;
      if (
        !ts.isExpressionStatement(step) ||
        !ts.isBlock(body) ||
        !ts.isCatchClause(clause) ||
        !clause.variableDeclaration ||
        !ts.isTryStatement(attempt) ||
        attempt.finallyBlock ||
        attempt.parent !== owner.body
      ) {
        return false;
      }
      const last = body.statements.at(-1);
      return Boolean(
        last &&
        ts.isThrowStatement(last) &&
        last.expression &&
        lexicalIdentity(last.expression, clause.variableDeclaration),
      );
    };
    const guardedCleanup = (call: ts.CallExpression) => {
      const step = call.parent;
      const body = step.parent;
      if (
        !ts.isExpressionStatement(step) ||
        !ts.isBlock(body) ||
        (body !== dispose.body && !rollsBack(call))
      ) {
        return undefined;
      }
      const previous = body.statements[body.statements.indexOf(step) - 1];
      const set = previous && ts.isExpressionStatement(previous) && previous.expression;
      return set &&
        ts.isBinaryExpression(set) &&
        set.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        lexicalIdentity(set.left, slot) &&
        set.right.kind === ts.SyntaxKind.TrueKeyword
        ? set
        : undefined;
    };
    // Each disposal must close the guard before touching the factory. The initializer and
    // the returned port are the only ways to invoke update.
    const updates: ts.CallExpression[] = [];
    const writes = new Set<ts.BinaryExpression>();
    const allowedWrites = new Set<ts.BinaryExpression>();
    let returnedCleanup = false;
    const unsafe = (site: ts.Node): true | undefined => {
      if (ts.isIdentifier(site)) {
        const use = site.parent;
        if (site.text === "eval") {
          return true;
        }
        if (site !== local.name && site !== updatePort.name && matches(site, local)) {
          if (
            !ts.isCallExpression(use) ||
            use.expression !== site ||
            use.questionDotToken ||
            phase(use) !== owner ||
            use.pos < local.end ||
            use.arguments.length !== 1 ||
            !owner.parameters.some((parameter) => lexicalIdentity(use.arguments[0]!, parameter))
          ) {
            return true;
          }
          const step = use.parent;
          const container = step.parent;
          if (
            !ts.isExpressionStatement(step) ||
            (container !== owner.body &&
              !(
                ts.isTryStatement(container.parent) &&
                container.parent.tryBlock === container &&
                container.parent.parent === owner.body
              ))
          ) {
            return true;
          }
          updates.push(use);
        }
        if (
          namedDisposer &&
          ts.isVariableDeclaration(namedDisposer) &&
          site !== namedDisposer.name &&
          ts.isShorthandPropertyAssignment(disposePort) &&
          site !== disposePort.name &&
          matches(site, namedDisposer) &&
          (!ts.isCallExpression(use) ||
            use.expression !== site ||
            use.questionDotToken ||
            use.arguments.length ||
            !rollsBack(use))
        ) {
          return true;
        }
        if (site !== factory.name && matches(site, factory)) {
          if (
            !ts.isPropertyAccessExpression(use) ||
            use.expression !== site ||
            use.questionDotToken
          ) {
            return true;
          }
          if (use.name.text !== "dispose") {
            return undefined;
          }
          const call = use.parent;
          if (
            use.questionDotToken ||
            !ts.isCallExpression(call) ||
            call.expression !== use ||
            call.questionDotToken ||
            call.arguments.length
          ) {
            return true;
          }
          const set = guardedCleanup(call);
          if (!set) {
            return true;
          }
          allowedWrites.add(set);
          returnedCleanup ||= phase(call) === dispose;
        }
        if (matches(site, slot)) {
          if (
            ts.isBinaryExpression(use) &&
            use.left === site &&
            use.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
            use.operatorToken.kind <= ts.SyntaxKind.LastAssignment
          ) {
            writes.add(use);
          } else if (
            (ts.isPrefixUnaryExpression(use) && use.operator !== ts.SyntaxKind.ExclamationToken) ||
            ts.isPostfixUnaryExpression(use) ||
            ts.isShorthandPropertyAssignment(use)
          ) {
            return true;
          }
        }
      }
      return ts.forEachChild(site, unsafe);
    };
    return (
      !unsafe(owner.body) &&
      returnedCleanup &&
      updates.length === 1 &&
      [...writes].every((write) => allowedWrites.has(write))
    );
  };

  const certifiedMemberMetadata = (node: ts.Expression): boolean => {
    const alias = lexicalDeclaration(node);
    if (
      !alias ||
      !ts.isVariableDeclaration(alias) ||
      !isConst(alias) ||
      !alias.initializer ||
      !ts.isPropertyAccessExpression(alias.initializer) ||
      alias.initializer.questionDotToken ||
      alias.end > node.pos ||
      !stable(node, false, writesOnly)
    ) {
      return false;
    }
    const { expression, name } = alias.initializer;
    const factoryResult = origin(expression);
    if (
      !factoryResult ||
      !ts.isVariableDeclaration(factoryResult) ||
      !isConst(factoryResult) ||
      !factoryResult.initializer ||
      !ts.isCallExpression(factoryResult.initializer) ||
      !ts.isIdentifier(factoryResult.initializer.expression) ||
      !factoryFor(factoryResult.initializer.expression)?.has(name.text) ||
      escaped(reference(expression))
    ) {
      return false;
    }
    const owner = phase(alias);
    const key = reference(node);
    if (!(bound.get(key) ?? []).some((proof) => proof.owner === owner && proof.end <= alias.pos)) {
      return false;
    }
    if (phase(node) !== owner) {
      return retainedMemberUpdate(node, alias, factoryResult);
    }
    if (
      !stable(node, false, constructionLifetimes) ||
      lifecycleCalls.some(
        ({ key: disposed, site }) =>
          overlaps(key, disposed) && !returnedMethod(site, owner) && !failureCleanup(site),
      )
    ) {
      return false;
    }
    return true;
  };

  const factoryAssociations: FactoryAssociation[] = [];
  for (const statement of source.statements) {
    if (
      !ts.isFunctionDeclaration(statement) ||
      !synchronousCallable(statement) ||
      !statement.name ||
      !statement.body ||
      !clean(reference(statement.name)) ||
      !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ||
      !statement.body.statements.length ||
      !ts.isReturnStatement(statement.body.statements.at(-1)!)
    ) {
      continue;
    }
    const guaranteed = new Map<string, number>();
    const unconditional = (node: ts.Node, end: number): void => {
      if (
        ts.isFunctionLike(node) ||
        ts.isConditionalExpression(node) ||
        (ts.isBinaryExpression(node) &&
          [
            ts.SyntaxKind.AmpersandAmpersandToken,
            ts.SyntaxKind.BarBarToken,
            ts.SyntaxKind.QuestionQuestionToken,
          ].includes(node.operatorToken.kind)) ||
        (ts.isCallExpression(node) && node.questionDotToken)
      ) {
        return;
      }
      if (ts.isCallExpression(node) && canonicalBindingCall(node) && node.arguments[1]) {
        guaranteed.set(reference(node.arguments[1]), end);
      }
      const viewKey = ts.isCallExpression(node) ? viewBindingKey(node) : undefined;
      if (viewKey !== undefined) {
        guaranteed.set(viewKey, end);
      }
      ts.forEachChild(node, (child) => unconditional(child, end));
    };
    for (const item of statement.body.statements) {
      if (ts.isVariableStatement(item)) {
        for (const declaration of item.declarationList.declarations) {
          if (declaration.initializer) {
            unconditional(declaration.initializer, item.end);
          }
          if (
            item.declarationList.flags & ts.NodeFlags.Const &&
            ts.isIdentifier(declaration.name) &&
            declaration.initializer &&
            ts.isCallExpression(declaration.initializer)
          ) {
            const callee = declaration.initializer.expression;
            const factory = ts.isIdentifier(callee)
              ? factoryFor(callee)
              : rootFactory(declaration.initializer);
            for (const member of factory ?? []) {
              guaranteed.set(
                `${reference(declaration.name)}${member ? `.${member}` : ""}`,
                item.end,
              );
            }
          }
        }
      } else if (ts.isExpressionStatement(item)) {
        unconditional(item.expression, item.end);
      }
    }
    const returns: ts.ReturnStatement[] = [];
    let disposed = false;
    const collectReturns = (node: ts.Node): void => {
      if (node !== statement && ts.isFunctionLike(node)) {
        return;
      }
      if (ts.isReturnStatement(node)) {
        returns.push(node);
      }
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ["dispose", "remove"].includes(node.expression.name.text)
      ) {
        disposed = true;
      }
      ts.forEachChild(node, collectReturns);
    };
    collectReturns(statement.body);
    if (disposed || !returns.length) {
      continue;
    }
    const stableReturn = (expression: ts.Expression): boolean => {
      if (ts.isIdentifier(expression)) {
        const value = declaration(expression);
        return Boolean(
          value &&
          ts.isVariableDeclaration(value) &&
          ts.isVariableDeclarationList(value.parent) &&
          value.parent.flags & ts.NodeFlags.Const,
        );
      }
      return false;
    };
    const returnedBinding = (expression: ts.Expression, position: number): boolean => {
      const key = controlKey(expression);
      const control = rootControls.get(key);
      return (
        (hasBinding(expression, false, statement, position) ||
          (control !== undefined &&
            phase(control) === statement &&
            clean(key, false, writesOnly))) &&
        (guaranteed.get(key) ?? Infinity) <= position
      );
    };
    const members = (expression: ts.Expression | undefined, position: number): Set<string> => {
      if (!expression) {
        return new Set();
      }
      if (stableReturn(expression) && returnedBinding(expression, position)) {
        return new Set([""]);
      }
      if (ts.isIdentifier(expression) && stableReturn(expression) && stable(expression)) {
        const prefix = `${reference(expression)}.`;
        return new Set(
          [...guaranteed.keys()].flatMap((key) => {
            if (!key.startsWith(prefix)) {
              return [];
            }
            const member = key.slice(prefix.length);
            if (member.includes(".")) {
              return [];
            }
            const value = ts.factory.createElementAccessExpression(
              expression,
              ts.factory.createStringLiteral(member),
            );
            return returnedBinding(value, position) ? [member] : [];
          }),
        );
      }
      if (ts.isObjectLiteralExpression(expression)) {
        if (
          expression.properties.some(
            (property) =>
              ts.isSpreadAssignment(property) ||
              (property.name && ts.isComputedPropertyName(property.name)),
          )
        ) {
          return new Set();
        }
        const result = new Set<string>();
        for (const property of expression.properties) {
          const name = property.name;
          if (
            !name ||
            (!ts.isIdentifier(name) && !ts.isStringLiteralLike(name) && !ts.isNumericLiteral(name))
          ) {
            return new Set();
          }
          const key = ts.isNumericLiteral(name) ? String(Number(name.text)) : name.text;
          // An explicit later property replaces an earlier data value, including accessors and methods.
          result.delete(key);
          const value = ts.isShorthandPropertyAssignment(property)
            ? property.name
            : ts.isPropertyAssignment(property)
              ? property.initializer
              : undefined;
          if (value && returnedBinding(value, position)) {
            result.add(key);
          }
        }
        return result;
      }
      return new Set();
    };
    const candidates = returns.map((value) => members(value.expression, value.pos));
    const common = [...candidates[0]!].filter((member) =>
      candidates.every((candidate) => candidate.has(member)),
    );
    if (common.length) {
      factoryAssociations.push({
        exportName: statement.name.text,
        line: source.getLineAndCharacterOfPosition(statement.getStart(source)).line + 1,
        members: common.sort(),
        path,
      });
    }
  }
  // These categories prove only local callback effects. Unresolved helper calls stay reviewable.
  const callbackFacts = (argument: ts.Expression | undefined, keyboard: boolean) => {
    const declared = argument && ts.isIdentifier(argument) ? declaration(argument) : undefined;
    const callback =
      argument && ts.isIdentifier(argument)
        ? declared && ts.isFunctionDeclaration(declared)
          ? declared
          : declared && ts.isVariableDeclaration(declared)
            ? declared.initializer
            : undefined
        : argument;
    if (
      !callback ||
      (!ts.isArrowFunction(callback) &&
        !ts.isFunctionExpression(callback) &&
        !ts.isFunctionDeclaration(callback)) ||
      !callback.body
    ) {
      return undefined;
    }
    let focus = false,
      registered = false,
      sampled = false;
    const localConst = (node: ts.Expression) => {
      const value = lexicalDeclaration(node);
      return value &&
        ts.isVariableDeclaration(value) &&
        value.parent.flags & ts.NodeFlags.Const &&
        phase(value) === callback &&
        stable(node)
        ? value.initializer
        : undefined;
    };
    const nativeMethod = (callee: ts.PropertyAccessExpression, ...prototypes: string[]) =>
      !callee.questionDotToken &&
      clean(reference(callee), true) &&
      ![...writes].some((key) =>
        prototypes.some(
          (type) =>
            key.includes(`:${type}.prototype`) &&
            (key.endsWith(".prototype") || key.endsWith(`.${callee.name.text}`)),
        ),
      );
    const elementValue = (node: ts.Expression, throughHelper = false): boolean => {
      if (!ts.isIdentifier(node) || !stable(node) || !clean(`${reference(node)}.closest`)) {
        return false;
      }
      const value = origin(node);
      if (!value || !ts.isVariableDeclaration(value) || !value.initializer) {
        return false;
      }
      const init = value.initializer;
      if (
        ts.isPropertyAccessExpression(init) &&
        !init.questionDotToken &&
        ts.isIdentifier(value.name)
      ) {
        const factoryResult = origin(init.expression);
        const factory =
          factoryResult && ts.isVariableDeclaration(factoryResult) && factoryResult.initializer;
        return Boolean(
          factory &&
          ts.isCallExpression(factory) &&
          ts.isIdentifier(factory.expression) &&
          factoryFor(factory.expression)?.has(init.name.text) &&
          hasBinding(value.name, false, phase(value), value.end),
        );
      }
      if (!ts.isCallExpression(init) || init.questionDotToken) {
        return false;
      }
      const callee = init.expression;
      if (ts.isPropertyAccessExpression(callee)) {
        const receiver = callee.expression;
        return (
          callee.name.text === "createElement" &&
          ts.isIdentifier(receiver) &&
          receiver.text === "document" &&
          !lexicalDeclaration(receiver) &&
          nativeMethod(callee, "Document", "HTMLDocument") &&
          init.arguments.length === 1 &&
          ts.isStringLiteral(init.arguments[0]!)
        );
      }
      if (throughHelper || !ts.isIdentifier(callee) || !stable(callee)) {
        return false;
      }
      const helper = lexicalValue(callee);
      const fn = helper && ts.isVariableDeclaration(helper) ? helper.initializer : undefined;
      if (!fn || !ts.isArrowFunction(fn) || !synchronousCallable(fn) || !ts.isBlock(fn.body)) {
        return false;
      }
      const result = fn.body.statements.at(-1);
      return Boolean(
        result &&
        ts.isReturnStatement(result) &&
        result.expression &&
        immediateWrapperCall(result.expression, fn) &&
        elementValue(result.expression, true),
      );
    };
    const focusQuery = (node: ts.Expression): boolean =>
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "querySelectorAll" &&
      nativeMethod(node.expression, "Element", "HTMLElement") &&
      elementValue(node.expression.expression) &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0]!);
    const visibilityPredicate = (node: ts.Expression): boolean => {
      if (
        !ts.isArrowFunction(node) ||
        !synchronousCallable(node) ||
        node.parameters.length !== 1 ||
        !ts.isIdentifier(node.parameters[0]!.name) ||
        node.parameters[0]!.initializer ||
        !ts.isBinaryExpression(node.body) ||
        node.body.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        return false;
      }
      const own = (value: ts.Expression, method: string): value is ts.PropertyAccessExpression =>
        ts.isPropertyAccessExpression(value) &&
        !value.questionDotToken &&
        value.name.text === method &&
        lexicalIdentity(value.expression, node.parameters[0]!);
      const { left, right } = node.body;
      if (
        !ts.isPrefixUnaryExpression(left) ||
        left.operator !== ts.SyntaxKind.ExclamationToken ||
        !ts.isCallExpression(left.operand) ||
        left.operand.questionDotToken ||
        !own(left.operand.expression, "closest") ||
        !nativeMethod(left.operand.expression, "Element", "HTMLElement") ||
        left.operand.arguments.length !== 1 ||
        !ts.isStringLiteral(left.operand.arguments[0]!) ||
        [...writes].some((key) => key.endsWith(".closest"))
      ) {
        return false;
      }
      return (
        ts.isPrefixUnaryExpression(right) &&
        right.operator === ts.SyntaxKind.ExclamationToken &&
        own(right.operand, "hidden")
      );
    };
    const focusFilter = (node: ts.CallExpression): boolean => {
      if (
        !keyboard ||
        node.questionDotToken ||
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== "filter" ||
        !nativeMethod(node.expression, "Array") ||
        node.arguments.length !== 1 ||
        !visibilityPredicate(node.arguments[0]!)
      ) {
        return false;
      }
      const order = localConst(node.expression.expression);
      return Boolean(
        order &&
        ts.isArrayLiteralExpression(order) &&
        order.elements.every((item) =>
          ts.isSpreadElement(item) ? focusQuery(item.expression) : elementValue(item),
        ),
      );
    };
    const arrayValue = (node: ts.Expression): boolean => {
      if (ts.isArrayLiteralExpression(node)) {
        return true;
      }
      const value = origin(node);
      return Boolean(
        stable(node, true) &&
        !escaped(reference(node)) &&
        value &&
        ts.isVariableDeclaration(value) &&
        value.initializer &&
        (ts.isArrayLiteralExpression(value.initializer) ||
          (localConst(node) &&
            ts.isCallExpression(value.initializer) &&
            focusFilter(value.initializer))),
      );
    };
    const setValue = (node: ts.Expression): boolean => {
      const value = origin(node);
      return Boolean(
        stable(node, true) &&
        !escaped(reference(node)) &&
        value &&
        ts.isVariableDeclaration(value) &&
        value.initializer &&
        ts.isNewExpression(value.initializer) &&
        ts.isIdentifier(value.initializer.expression) &&
        value.initializer.expression.text === "Set",
      );
    };
    // The root resolves the foreground action under its own guards, as a press would.
    const registeredValue = (node: ts.Expression): boolean => {
      const value = ts.isCallExpression(node) ? undefined : lexicalValue(node);
      const call =
        value && ts.isVariableDeclaration(value) && isConst(value) ? value.initializer : node;
      return Boolean(
        call && ts.isCallExpression(call) && rootMethod(call, ["resolveForeground"]) !== undefined,
      );
    };
    let writesOuter = false;
    let unknown = false,
      suppression = false,
      coordinates = false,
      editing = false;
    const inspect = (node: ts.Node): void => {
      if (
        keyboard &&
        ts.isSpreadElement(node) &&
        ts.isArrayLiteralExpression(node.parent) &&
        focusQuery(node.expression)
      ) {
        return;
      }
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      ) {
        if (!ts.isIdentifier(node.left)) {
          unknown = true;
        } else {
          const target = declaration(node.left);
          if (!target || target.pos < callback.pos || target.end > callback.end) {
            writesOuter = true;
          }
        }
      }
      if (
        ts.isNewExpression(node) ||
        ts.isPostfixUnaryExpression(node) ||
        (ts.isPrefixUnaryExpression(node) &&
          [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) ||
        ts.isDeleteExpression(node) ||
        ts.isAwaitExpression(node)
      ) {
        unknown = true;
      }
      if (ts.isCallExpression(node)) {
        const callee = node.expression;
        if (focusFilter(node)) {
          // The predicate was checked in full. Other nested callbacks remain unresolved.
          return;
        }
        if (
          ts.isPropertyAccessExpression(callee) &&
          ["preventDefault", "stopPropagation", "stopImmediatePropagation"].includes(
            callee.name.text,
          ) &&
          callback.parameters.some(
            (parameter) =>
              ts.isIdentifier(parameter.name) &&
              reference(parameter.name) === reference(callee.expression),
          )
        ) {
          suppression = true;
        } else if (ts.isIdentifier(callee) && focusFunctions.has(reference(callee))) {
          focus = true;
        } else if (
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === "focus" &&
          hasBinding(callee.expression) &&
          clean(`${reference(callee.expression)}.focus`, true)
        ) {
          focus = true;
        } else if (
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === "activate" &&
          registeredValue(callee.expression)
        ) {
          registered = true;
        } else if (rootMethod(node, ["resolveForeground"])) {
          // Resolving the foreground action reads root state; only its activate() acts.
        } else if (
          ts.isPropertyAccessExpression(callee) &&
          ["indexOf", "at", "includes"].includes(callee.name.text) &&
          (!keyboard || nativeMethod(callee, "Array")) &&
          arrayValue(callee.expression)
        ) {
          // Read-only native array operations do not invoke an action callback.
        } else if (
          ts.isPropertyAccessExpression(callee) &&
          ["add", "delete", "clear"].includes(callee.name.text) &&
          setValue(callee.expression)
        ) {
          sampled = true;
          writesOuter = true;
        } else {
          unknown = true;
        }
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        callback.parameters.some(
          (parameter) =>
            ts.isIdentifier(parameter.name) &&
            reference(parameter.name) === reference(node.expression),
        )
      ) {
        if (
          ["clientX", "clientY", "pageX", "pageY", "movementX", "movementY"].includes(
            node.name.text,
          )
        ) {
          coordinates = true;
        }
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        node.name.text === "value" &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "target" &&
        callback.parameters.some(
          (parameter) =>
            ts.isIdentifier(parameter.name) &&
            reference(parameter.name) ===
              reference((node.expression as ts.PropertyAccessExpression).expression),
        )
      ) {
        editing = true;
      }
      // Nested callbacks and dynamic calls must not disappear behind a non-action classification.
      if (node !== callback && (ts.isArrowFunction(node) || ts.isFunctionExpression(node))) {
        unknown = true;
      }
      ts.forEachChild(node, inspect);
    };
    inspect(callback.body);
    return { coordinates, editing, focus, registered, sampled, suppression, unknown, writesOuter };
  };
  // A compatibility click may consume a private pointer latch and suppress the browser click.
  // Prove the whole click body and every use of its slot, independently of the handler's name.
  const consumesPointerLatch = (call: ts.CallExpression): boolean => {
    const click = call.arguments[1];
    if (
      call.arguments.length !== 3 ||
      call.arguments[2]?.kind !== ts.SyntaxKind.TrueKeyword ||
      !click ||
      !ts.isArrowFunction(click) ||
      !ts.isBlock(click.body)
    ) {
      return false;
    }

    // Require the local DOM element (or a const iteration over such elements), not an
    // arbitrary object with an addEventListener method.
    const fixed = (node: ts.Expression) =>
      ![...writes].some((value) => overlaps(reference(node), value));
    const domElement = (node: ts.Expression): boolean => {
      const entry = lexicalDeclaration(node);
      if (
        !entry ||
        !ts.isVariableDeclaration(entry) ||
        !(entry.parent.flags & ts.NodeFlags.Const) ||
        !fixed(node)
      ) {
        return false;
      }
      const init = entry.initializer;
      return (
        init !== undefined &&
        ts.isCallExpression(init) &&
        ts.isPropertyAccessExpression(init.expression) &&
        init.expression.name.text === "createElement" &&
        ts.isIdentifier(init.expression.expression) &&
        init.expression.expression.text === "document" &&
        !lexicalDeclaration(init.expression.expression) &&
        init.arguments.length === 1 &&
        ts.isStringLiteral(init.arguments[0]!)
      );
    };
    const target = ts.isPropertyAccessExpression(call.expression)
      ? call.expression.expression
      : undefined;
    const receiver = target && lexicalDeclaration(target);
    if (
      !target ||
      !receiver ||
      !ts.isVariableDeclaration(receiver) ||
      !(receiver.parent.flags & ts.NodeFlags.Const) ||
      !fixed(target)
    ) {
      return false;
    }
    const loop = receiver.parent.parent;
    if (
      !domElement(target) &&
      !(
        ts.isForOfStatement(loop) &&
        loop.initializer === receiver.parent &&
        ts.isArrayLiteralExpression(loop.expression) &&
        loop.expression.elements.length &&
        loop.expression.elements.every(domElement)
      )
    ) {
      return false;
    }
    const method = `${reference(target)}.addEventListener`;
    // Disposal is irrelevant to proving the method's identity. Method/receiver writes are not.
    if ([...writes].some((value) => overlaps(method, value, true))) {
      return false;
    }
    const listener = (handler: ts.ArrowFunction, events: readonly string[]) => {
      const registration = handler.parent;
      if (
        !ts.isCallExpression(registration) ||
        registration.arguments[1] !== handler ||
        !ts.isPropertyAccessExpression(registration.expression) ||
        registration.expression.name.text !== "addEventListener" ||
        !lexicalIdentity(registration.expression.expression, receiver) ||
        !registration.arguments[0] ||
        handler.modifiers?.length ||
        handler.parameters.length !== 1
      ) {
        return undefined;
      }
      const name = registration.arguments[0];
      if (ts.isIdentifier(name) && !stable(name)) {
        return undefined;
      }
      const names = eventNames(name);
      const [parameter] = handler.parameters;
      return names.length &&
        names.every((name) => events.includes(name)) &&
        parameter &&
        ts.isIdentifier(parameter.name) &&
        !parameter.initializer &&
        !parameter.dotDotDotToken
        ? parameter
        : undefined;
    };
    const event = listener(click, ["click"]);
    if (!event) {
      return false;
    }
    const property = (node: ts.Expression, parameter: ts.ParameterDeclaration, name: string) =>
      ts.isPropertyAccessExpression(node) &&
      !node.questionDotToken &&
      node.name.text === name &&
      lexicalIdentity(node.expression, parameter);
    const assignment = (statement: ts.Statement | undefined) =>
      statement &&
      ts.isExpressionStatement(statement) &&
      ts.isBinaryExpression(statement.expression) &&
      statement.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken
        ? statement.expression
        : undefined;
    const comparison = (node: ts.Node, operator: ts.SyntaxKind) =>
      ts.isBinaryExpression(node) && node.operatorToken.kind === operator ? node : undefined;
    const terms = (expression: ts.Expression, join: ts.SyntaxKind): ts.Expression[] => {
      if (ts.isParenthesizedExpression(expression)) {
        return terms(expression.expression, join);
      }
      const tree = comparison(expression, join);
      return tree ? [...terms(tree.left, join), ...terms(tree.right, join)] : [expression];
    };
    const zero = (node: ts.Expression) => ts.isNumericLiteral(node) && Number(node.text) === 0;
    const empty = (node: ts.Expression) =>
      node.kind === ts.SyntaxKind.NullKeyword ||
      (ts.isIdentifier(node) && node.text === "undefined" && !lexicalDeclaration(node));
    const scalar = (name: ts.Expression) => {
      const slot = lexicalDeclaration(name);
      if (
        !slot ||
        !ts.isVariableDeclaration(slot) ||
        !ts.isIdentifier(slot.name) ||
        !ts.isVariableDeclarationList(slot.parent) ||
        !(slot.parent.flags & ts.NodeFlags.Let) ||
        !ts.isVariableStatement(slot.parent.parent) ||
        !ts.isBlock(slot.parent.parent.parent) ||
        slot.pos >= click.pos ||
        phase(slot) === source ||
        phase(slot) !== phase(click)
      ) {
        return undefined;
      }
      const types = slot.type && ts.isUnionTypeNode(slot.type) ? slot.type.types : [];
      if (types.length !== 2 || !types.some((item) => item.kind === ts.SyntaxKind.NumberKeyword)) {
        return undefined;
      }
      if (
        slot.initializer?.kind === ts.SyntaxKind.NullKeyword &&
        types.some(
          (item) => ts.isLiteralTypeNode(item) && item.literal.kind === ts.SyntaxKind.NullKeyword,
        )
      ) {
        return { sentinel: ts.SyntaxKind.NullKeyword, slot };
      }
      return types.some((item) => item.kind === ts.SyntaxKind.UndefinedKeyword) &&
        (!slot.initializer || (ts.isIdentifier(slot.initializer) && empty(slot.initializer)))
        ? { sentinel: ts.SyntaxKind.Identifier, slot }
        : undefined;
    };
    const isEmpty = (node: ts.Expression, sentinel: ts.SyntaxKind) =>
      node.kind === sentinel && empty(node);

    const statements = [...click.body.statements];
    const local = statements[0];
    let compatibility: ts.VariableDeclaration | undefined;
    if (local && ts.isVariableStatement(local)) {
      if (
        !(local.declarationList.flags & ts.NodeFlags.Const) ||
        local.declarationList.declarations.length !== 1
      ) {
        return false;
      }
      [compatibility] = local.declarationList.declarations;
      statements.shift();
    }
    const gate = statements.shift();
    if (!gate || !ts.isIfStatement(gate) || gate.elseStatement || !ts.isBlock(gate.thenStatement)) {
      return false;
    }
    const earlyReturn =
      gate.thenStatement.statements.length === 1 ? gate.thenStatement.statements[0] : undefined;
    const rejects =
      earlyReturn !== undefined && ts.isReturnStatement(earlyReturn) && !earlyReturn.expression;
    if (!rejects && statements.length) {
      return false;
    }
    const effects = rejects ? statements : gate.thenStatement.statements;
    const reset = assignment(effects[0]);
    const latch = reset && scalar(reset.left);
    if (!reset || !latch || !isEmpty(reset.right, latch.sentinel) || effects.length !== 3) {
      return false;
    }
    const suppresses = (statement: ts.Statement | undefined, method: string) =>
      statement &&
      ts.isExpressionStatement(statement) &&
      ts.isCallExpression(statement.expression) &&
      !statement.expression.questionDotToken &&
      statement.expression.arguments.length === 0 &&
      property(statement.expression.expression, event, method);
    if (
      !suppresses(effects[1], "preventDefault") ||
      !(
        suppresses(effects[2], "stopPropagation") ||
        suppresses(effects[2], "stopImmediatePropagation")
      )
    ) {
      return false;
    }

    let latest: ReturnType<typeof scalar>;
    let fallbackRead: ts.Expression | undefined;
    if (compatibility) {
      const value = compatibility.initializer;
      const check =
        value && ts.isConditionalExpression(value)
          ? comparison(value.condition, ts.SyntaxKind.EqualsEqualsEqualsToken)
          : undefined;
      if (
        !value ||
        !ts.isConditionalExpression(value) ||
        !check ||
        !ts.isTypeOfExpression(check.left) ||
        !property(check.left.expression, event, "pointerId") ||
        !ts.isStringLiteral(check.right) ||
        check.right.text !== "number" ||
        !property(value.whenTrue, event, "pointerId")
      ) {
        return false;
      }
      fallbackRead = value.whenFalse;
      latest = scalar(fallbackRead);
      if (!latest || latest.slot === latch.slot || latest.sentinel !== ts.SyntaxKind.Identifier) {
        return false;
      }
    }
    const clauses = terms(
      gate.expression,
      rejects ? ts.SyntaxKind.BarBarToken : ts.SyntaxKind.AmpersandAmpersandToken,
    );
    const predicate = rejects
      ? ts.SyntaxKind.ExclamationEqualsEqualsToken
      : ts.SyntaxKind.EqualsEqualsEqualsToken;
    const detail = clauses.find((node) => {
      const expr = comparison(
        node,
        rejects
          ? ts.SyntaxKind.EqualsEqualsEqualsToken
          : ts.SyntaxKind.ExclamationEqualsEqualsToken,
      );
      return expr && property(expr.left, event, "detail") && zero(expr.right);
    });
    const matches = clauses.find((node) => {
      const expr = comparison(node, predicate);
      return (
        expr &&
        [expr.left, expr.right].some(
          (side, index) =>
            lexicalIdentity(side, latch.slot) &&
            (compatibility
              ? lexicalIdentity(index ? expr.left : expr.right, compatibility)
              : property(index ? expr.left : expr.right, event, "pointerId")),
        )
      );
    });
    const armed = clauses.find((node) => {
      const expr = comparison(
        node,
        rejects
          ? ts.SyntaxKind.EqualsEqualsEqualsToken
          : ts.SyntaxKind.ExclamationEqualsEqualsToken,
      );
      return expr && lexicalIdentity(expr.left, latch.slot) && isEmpty(expr.right, latch.sentinel);
    });
    if (!detail || !matches || (compatibility && !armed) || clauses.length !== (armed ? 3 : 2)) {
      return false;
    }

    // Other uses can arm the slot from a pointer listener or clear it. A read outside
    // click may only gate another clear, so changing the slot cannot enable an action.
    const accesses = (value: NonNullable<ReturnType<typeof scalar>>, fallback: boolean) => {
      const { sentinel, slot } = value;
      let armedFromPointer = false;
      let valid = true;
      const inspect = (node: ts.Node): void => {
        if (!valid) {
          return;
        }
        if (ts.isWithStatement(node) || (ts.isIdentifier(node) && node.text === "eval")) {
          valid = false;
          return;
        }
        if (
          ts.isIdentifier(slot.name) &&
          ts.isIdentifier(node) &&
          node.text === slot.name.text &&
          node !== slot.name
        ) {
          const parent = node.parent;
          // A shorthand property's symbol may be the property rather than the local value.
          const shorthand = ts.isShorthandPropertyAssignment(parent) && parent.name === node;
          if (shorthand || lexicalIdentity(node, slot)) {
            if (node === fallbackRead || (!fallback && (parent === matches || parent === armed))) {
              return;
            }
            const write = comparison(parent, ts.SyntaxKind.EqualsToken);
            if (write?.left === node && ts.isExpressionStatement(write.parent)) {
              if (isEmpty(write.right, sentinel)) {
                return;
              }
              const handler = phase(write);
              const parameter = ts.isArrowFunction(handler)
                ? listener(handler, fallback ? ["pointerdown"] : ["pointerdown", "pointermove"])
                : undefined;
              if (parameter && property(write.right, parameter, "pointerId")) {
                armedFromPointer = true;
                return;
              }
            }
            if (!fallback) {
              const read = comparison(parent, ts.SyntaxKind.EqualsEqualsEqualsToken);
              if (read && (read.left === node || read.right === node)) {
                for (
                  let guard: ts.Node = read;
                  guard && !ts.isStatement(guard);
                  guard = guard.parent
                ) {
                  if (!ts.isIfStatement(guard.parent) || guard.parent.expression !== guard) {
                    continue;
                  }
                  const branch = guard.parent;
                  const handler = phase(branch);
                  const parameter = ts.isArrowFunction(handler)
                    ? listener(handler, ["pointerdown", "pointerup", "pointercancel"])
                    : undefined;
                  const body = ts.isBlock(branch.thenStatement)
                    ? branch.thenStatement.statements
                    : [];
                  const clear = body.length === 1 && assignment(body[0]);
                  if (
                    parameter &&
                    !branch.elseStatement &&
                    terms(branch.expression, ts.SyntaxKind.AmpersandAmpersandToken).at(-1) ===
                      read &&
                    property(read.left === node ? read.right : read.left, parameter, "pointerId") &&
                    clear &&
                    lexicalIdentity(clear.left, slot) &&
                    isEmpty(clear.right, sentinel)
                  ) {
                    return;
                  }
                }
              }
            }
            valid = false;
            return;
          }
        }
        ts.forEachChild(node, inspect);
      };
      ts.forEachChild(slot.parent.parent.parent, inspect);
      return valid && armedFromPointer;
    };
    return accesses(latch, false) && (!latest || accesses(latest, true));
  };
  const findings: ActionBindingFinding[] = [];
  const runtimeAssertions: (AssertionSite & { readonly kind: RuntimeAssertionKind })[] = [];
  const unresolvedRuntimeAssertions: AssertionSite[] = [];
  const assertionSite = (node: ts.CallExpression): AssertionSite => ({
    line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
    path,
    source: node.getText(source),
  });
  const record = (
    kind: ActionBindingFinding["kind"],
    node: ts.Node,
    classification?: ActionBindingFinding["classification"],
    evidence?: string,
  ) => {
    findings.push({
      kind,
      ...(classification ? { classification } : {}),
      ...(evidence ? { evidence } : {}),
      line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
      path,
      source: node.getText(source),
    });
  };
  // Registration proves input ownership. The standard skin also needs Kit construction.
  const checkStandardButtonClass = (
    site: ts.Node,
    target: ts.Expression,
    classes: readonly ts.Expression[],
  ) => {
    if (
      !classes.some((value) =>
        strings(value).some((text) =>
          text.split(/\s+/u).some((name) => name === "ada-button" || name === "ada-close"),
        ),
      )
    ) {
      return;
    }
    const control = origin(target);
    if (
      control &&
      ts.isVariableDeclaration(control) &&
      ts.isIdentifier(control.name) &&
      unwritten(target) &&
      unwritten(control.name) &&
      createsNative(control.initializer, "button")
    ) {
      record(
        "raw-standard-button",
        site,
        undefined,
        "A native button uses an Ada standard button skin without Kit construction",
      );
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === "assertBound") {
        if (node.arguments.length <= 1 && rootMethod(node, ["assertBound"])) {
          runtimeAssertions.push({ ...assertionSite(node), kind: "live-root" });
        } else {
          unresolvedRuntimeAssertions.push(assertionSite(node));
        }
      }
      // Only Ada's policy module may construct a Kit root; any other root bypasses its guards.
      if (
        kitDomImport("createActionRoot", "actionRoot", callee) &&
        !context.actionModules.has(source)
      ) {
        record("legacy-root", node);
      }
      if (
        ts.isPropertyAccessExpression(callee) &&
        ["addEventListener", "on", "addListener"].includes(callee.name.text)
      ) {
        const event = node.arguments[0];
        const names = event ? eventNames(event) : [];
        const discrete = names.some((name) => ["click", "dblclick"].includes(name));
        const pointer = names.some((name) =>
          /^(?:(?:got|lost)pointercapture$|pointer|touch|mouse|wheel|keydown|keyup)/.test(name),
        );
        const editing = names.some((name) => ["input", "change", "beforeinput"].includes(name));
        const keyboard =
          names.length > 0 && names.every((name) => ["keydown", "keyup"].includes(name));
        const facts = callbackFacts(node.arguments[1], keyboard);
        if (keyboard && facts && !facts.unknown && !facts.writesOuter && facts.registered) {
          record(
            "registered-action",
            node,
            "registered-keyboard",
            "Keyboard dispatch activates the foreground action its root resolves",
          );
        } else if (
          keyboard &&
          facts &&
          !facts.unknown &&
          !facts.writesOuter &&
          facts.focus &&
          !facts.registered
        ) {
          record(
            "non-action",
            node,
            "keyboard-focus",
            "Only native focus/public focusTarget and event suppression; no action callback",
          );
        } else if (
          (discrete || pointer || editing) &&
          facts &&
          !facts.unknown &&
          facts.suppression &&
          !facts.writesOuter &&
          !facts.coordinates &&
          !facts.editing &&
          !facts.focus &&
          !facts.registered &&
          !facts.sampled
        ) {
          record(
            "non-action",
            node,
            "suppressor",
            "Only event suppression and local statements; no action/helper call",
          );
        } else if (discrete && consumesPointerLatch(node)) {
          record(
            "non-action",
            node,
            "suppressor",
            "Capture click only clears a private pointer latch used for suppression and cancels the browser event",
          );
        } else if (discrete) {
          record("raw-discrete", node);
        } else if (pointer) {
          record(
            "gesture-review",
            node,
            facts && !facts.unknown && facts.coordinates
              ? "drag-state"
              : facts && !facts.unknown && facts.sampled
                ? "continuous-state"
                : "unclassified",
            "Pointer callbacks remain blocking until their state/effects and discrete release paths are resolved",
          );
        } else if (editing) {
          record(
            facts && !facts.unknown && facts.editing && !facts.registered && !facts.sampled
              ? "non-action"
              : "unresolved-event",
            node,
            facts && !facts.unknown && facts.editing && !facts.registered && !facts.sampled
              ? "editing-state"
              : "unclassified",
          );
        } else if (!names.length) {
          record("unresolved-event", node);
        }
      }
      if (dot(callee, "add") && dot(callee.expression, "classList")) {
        checkStandardButtonClass(node, callee.expression.expression, node.arguments);
      }
      if (dot(callee, "setAttribute") && literal(node.arguments[0], "class") && node.arguments[1]) {
        checkStandardButtonClass(node, callee.expression, [node.arguments[1]]);
      }
      // A Kit control outside a root has no binding: the root's factories construct controls, or
      // the root's bindView binds a constructed view.
      const kitControl =
        kitDomImport("createButton", "button", callee) ||
        kitDomImport("createHudDisc", "hudDisc", callee) ||
        kitDomImport("createFormRow", "formRow", callee) ||
        kitDomImport("createPager", "pager", callee) ||
        kitDomImport("createNavigationButton", "navigationControl", callee) ||
        kitDomImport("createNavigationDisc", "navigationControl", callee);
      if (kitControl && !boundView(node)) {
        record(
          "unbound-discrete",
          node,
          "unclassified",
          "Kit control constructed outside an action root factory",
        );
      } else if (kitDomImport("createCloseButton", "closeButton", callee)) {
        // A Kit close button is built outside the root and registered with root.bindView.
        const view =
          ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)
            ? node.parent.name
            : undefined;
        if (
          !view ||
          !(bound.get(`${reference(view)}.element`) ?? []).some(
            (proof) => proof.owner === phase(node),
          )
        ) {
          record(
            "unbound-discrete",
            node,
            "unclassified",
            "Kit close button not registered on an action root with bindView",
          );
        }
      } else if (createsButton(node)) {
        const target =
          ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)
            ? node.parent.name
            : node;
        if (!hasBinding(target, true) && !capturedConstruction(target)) {
          record(
            "unbound-discrete",
            node,
            "unclassified",
            "Native button lacks local binding proof; factory/cross-module association needs review",
          );
        }
      }
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === "setAttribute" &&
        node.arguments[0] &&
        node.arguments[1] &&
        strings(node.arguments[0]).includes("role") &&
        strings(node.arguments[1]).includes("button") &&
        !hasBinding(callee.expression) &&
        !rootElement(callee.expression, node)
      ) {
        record(
          "unbound-discrete",
          node,
          "unclassified",
          "Role-button has no local canonical binding proof",
        );
      }
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === "setAttribute" &&
        node.arguments[0] &&
        node.arguments[1] &&
        !hasBinding(callee.expression) &&
        !rootElement(callee.expression, node)
      ) {
        const names = strings(node.arguments[0]);
        const values = strings(node.arguments[1]);
        if (
          names.includes("data-action") ||
          (names.includes("type") &&
            values.some((value) => ["button", "submit", "reset"].includes(value)))
        ) {
          record(
            "unbound-discrete",
            node,
            "unclassified",
            "Action-bearing attribute lacks local binding proof",
          );
        }
      }
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === "setAttribute" &&
        node.arguments[0] &&
        strings(node.arguments[0]).some((name) => /^on(?:click|dblclick)$/i.test(name))
      ) {
        record("raw-discrete", node);
      }
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const name = ts.isPropertyAccessExpression(node.left)
        ? node.left.name.text
        : ts.isElementAccessExpression(node.left) && node.left.argumentExpression
          ? strings(node.left.argumentExpression)[0]
          : undefined;
      if (ts.isPropertyAccessExpression(node.left)) {
        const left = node.left;
        if (left.name.text === "className") {
          checkStandardButtonClass(node, left.expression, [node.right]);
        }
        const isActionType =
          left.name.text === "type" &&
          strings(node.right).some((value) => ["button", "submit", "reset"].includes(value));
        const isActionId =
          left.name.text === "action" &&
          ts.isPropertyAccessExpression(left.expression) &&
          left.expression.name.text === "dataset";
        const target =
          isActionId && ts.isPropertyAccessExpression(left.expression)
            ? left.expression.expression
            : left.expression;
        if (
          (isActionType || isActionId) &&
          !hasBinding(target) &&
          !immediateButtonRegistration(node, target) &&
          !capturedConstruction(target, node) &&
          !rootElement(target, node) &&
          !(isActionId && certifiedMemberMetadata(target))
        ) {
          record(
            "unbound-discrete",
            node,
            "unclassified",
            "Action-bearing property lacks local binding proof",
          );
        }
      }
      if (name && /^on(?:click|dblclick)$/i.test(name)) {
        record("raw-discrete", node);
      }
    }
    if (
      ts.isPropertyAssignment(node) &&
      /^on(?:click|dblclick)$/i.test(node.name.getText(source).replaceAll(/['"]/g, ""))
    ) {
      record("raw-discrete", node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { factoryAssociations, findings, runtimeAssertions, unresolvedRuntimeAssertions };
}

/** Reports bypasses without grandfathering existing consumer files. */
export function scanDiscreteActionBindings(path: string, text: string): ActionBindingFinding[] {
  const sources = new Map([[path, ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)]]);
  return scanSource(scanContext(sources), path, text).findings;
}

/** Only exported returned nodes with actual binding associations propagate across module imports. */
export function scanDiscreteActionProject(inputs: readonly DiscreteActionSource[]) {
  const sources = new Map(
    inputs.map(({ path, text }) => [
      path,
      ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
    ]),
  );
  const context = scanContext(sources);
  for (let pass = 0; pass <= inputs.length; pass++) {
    let changed = false;
    for (const input of inputs) {
      for (const proof of scanSource(context, input.path, input.text).factoryAssociations) {
        const key = `${proof.path}#${proof.exportName}`;
        const previous = context.factories.get(key);
        if (!previous || proof.members.some((member) => !previous.has(member))) {
          context.factories.set(key, new Set([...(previous ?? []), ...proof.members]));
          changed = true;
        }
      }
    }
    if (!changed) {
      break;
    }
  }
  const scans = inputs.map((input) => scanSource(context, input.path, input.text));
  return {
    factoryAssociations: scans.flatMap((scan) => scan.factoryAssociations),
    findings: scans.flatMap((scan) => scan.findings),
    runtimeAssertions: scans.flatMap((scan) => scan.runtimeAssertions),
    unresolvedRuntimeAssertions: scans.flatMap((scan) => scan.unresolvedRuntimeAssertions),
  };
}
