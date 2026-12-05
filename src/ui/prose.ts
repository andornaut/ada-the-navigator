/** The production prose element shared by cards and typed layout ports. */
export function createProse(text = ""): HTMLParagraphElement {
  const prose = document.createElement("p");
  prose.className = "ada-prose";
  prose.textContent = text;
  return prose;
}

/** Leads a text run with a semantic label and adds a separator when there is body copy. */
export function setProseText(element: HTMLElement, text: string, lead?: string): void {
  if (!lead) {
    element.textContent = text;
    return;
  }
  const document = element.ownerDocument;
  const label = document.createElement("strong");
  label.textContent = lead;
  if (!text) {
    element.replaceChildren(label);
    return;
  }
  const body = document.createElement("span");
  body.textContent = ` · ${text}`;
  element.replaceChildren(label, body);
}
