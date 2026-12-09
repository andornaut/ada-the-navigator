import type { ComponentNode, LayoutNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

export type DialoguePanelContainer = "frame" | "card" | "copy" | "body" | "portrait" | "column";
export type DialoguePanelNative =
  "title" | "face" | "speaker" | "words" | "choices" | "controls" | "skip" | "close";
export type DialoguePanelSchema = {
  container: { props: DialoguePanelContainer; slots: "children" };
  native: { props: DialoguePanelNative; slots: never };
};

const native = (id: DialoguePanelNative): ComponentNode<DialoguePanelSchema> => ({
  component: "native",
  key: id,
  kind: "component",
  props: id,
});
const container = (
  id: DialoguePanelContainer,
  children: LayoutNode<DialoguePanelSchema>[],
): ComponentNode<DialoguePanelSchema> => ({
  component: "container",
  key: id,
  kind: "component",
  props: id,
  slots: { children },
});

/**
 * Arrangement only: caller-owned native ports retain text, Art, actions and lifecycle. A panel
 * with its own close X is its own dialog, so its title heads the card above both columns as the
 * Kit modal title. A panel hosted in another card leaves the close X and the dialog's title to
 * that card, keeping any title at the top of its text column.
 */
export function dialoguePanelTree(
  includeSkip: boolean,
  includeClose = true,
  scrollChoices = false,
): ComponentNode<DialoguePanelSchema> {
  return container("frame", [
    container("card", [
      ...(includeClose ? [native("title")] : []),
      container("copy", [
        container("body", [
          ...(includeClose ? [] : [native("title")]),
          container("portrait", [native("face")]),
          native("speaker"),
          native("words"),
        ]),
      ]),
      container("column", [
        { ...native("choices"), ...(scrollChoices && { bounds: "scroll" }) },
        native("controls"),
      ]),
    ]),
    ...(includeSkip ? [native("skip")] : []),
    ...(includeClose ? [native("close")] : []),
  ]);
}

export type StoryPanelContainer = Exclude<DialoguePanelContainer, "frame"> | "controls";
export type StoryPanelNative =
  Exclude<DialoguePanelNative, "close" | "controls" | "skip"> | "previous" | "next";
export type StoryPanelSchema = {
  container: { props: StoryPanelContainer; slots: "children" };
  native: { props: StoryPanelNative; slots: never };
};

/** The Storybook's native navigation remains in the caller's existing focus order. */
export function storyPanelTree(): ComponentNode<StoryPanelSchema> {
  const leaf = (id: StoryPanelNative): ComponentNode<StoryPanelSchema> => ({
    component: "native",
    key: id,
    kind: "component",
    props: id,
  });
  const group = (
    id: StoryPanelContainer,
    children: ComponentNode<StoryPanelSchema>[],
  ): ComponentNode<StoryPanelSchema> => ({
    component: "container",
    key: id,
    kind: "component",
    props: id,
    slots: { children },
  });
  return group("card", [
    group("copy", [
      group("body", [
        leaf("title"),
        group("portrait", [leaf("face")]),
        leaf("speaker"),
        leaf("words"),
      ]),
    ]),
    group("column", [leaf("choices"), group("controls", [leaf("previous"), leaf("next")])]),
  ]);
}
