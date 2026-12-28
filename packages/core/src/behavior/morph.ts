/**
 * Changes an element's content to match new markup while keeping the elements that are already
 * there, so focus, hover and live regions survive a re-render. Subtrees with a name in
 * `data-clay-keep` belong to a controller and are left alone.
 */
export function morph(root: Element, markup: string): void {
  const template = root.ownerDocument.createElement("template");
  template.innerHTML = markup;
  syncChildren(root, template.content);
}

/**
 * Elements that come and go have a key, so the ones after them keep their place; the rest are
 * matched by position. Ids are not keys: an id is a prop and can change.
 */
function keyOf(node: Node): string {
  return node instanceof Element
    ? node.getAttribute("data-clay-keep") || node.getAttribute("data-clay-key") || ""
    : "";
}

const matches = (current: Node, next: Node) =>
  current.nodeName === next.nodeName && keyOf(current) === keyOf(next);

/** Skips comments: core never writes any, and frameworks mark their boundaries with them. */
function content(node: ChildNode | null): ChildNode | null {
  while (node?.nodeType === Node.COMMENT_NODE) node = node.nextSibling;
  return node;
}

function syncChildren(from: Element, to: ParentNode & Node): void {
  let current = content(from.firstChild);
  const drop = () => {
    const after = content(current!.nextSibling);
    current!.remove();
    current = after;
  };
  for (const next of [...to.childNodes]) {
    if (current && !matches(current, next)) {
      let found = keyOf(next) ? current : null;
      while (found && !matches(found, next)) found = content(found.nextSibling);
      if (found) {
        // Everything before it is gone from the new markup.
        while (current !== found) drop();
      } else if (keyOf(current)) {
        current.before(next);
        continue;
      }
    }
    if (!current) {
      from.append(next);
      continue;
    }
    const after = content(current.nextSibling);
    if (!matches(current, next)) current.replaceWith(next);
    else if (current instanceof Element) syncElement(current, next as Element);
    else if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    current = after;
  }
  while (current) drop();
}

function syncElement(current: Element, next: Element): void {
  if (current.hasAttribute("data-clay-keep")) return;
  for (const { name } of [...current.attributes])
    if (!next.hasAttribute(name)) current.removeAttribute(name);
  for (const { name, value } of next.attributes)
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  // The attribute is only the starting state once the user has touched the control.
  if (current instanceof HTMLInputElement) current.checked = next.hasAttribute("checked");
  syncChildren(current, next);
}
