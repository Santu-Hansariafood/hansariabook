const textAttributes = ["placeholder", "title", "aria-label", "alt"] as const;
const skippedTextParents =
  'input, textarea, script, style, [contenteditable="true"]';

export const toTitleCase = (value: string) =>
  value
    .toLowerCase()
    .replace(
      /(^|[\s,.])(\p{L})/gu,
      (_match, separator: string, letter: string) =>
        `${separator}${letter.toUpperCase()}`,
    );

const formatTextNode = (node: Node) => {
  const parent = node.parentElement;
  if (!parent || parent.closest(skippedTextParents)) return;
  const formatted = toTitleCase(node.nodeValue || "");
  if (node.nodeValue !== formatted) node.nodeValue = formatted;
};

const formatElementText = (element: Element) => {
  formatElementTextAttributes(element);
  element
    .querySelectorAll("*")
    .forEach((child) => formatElementTextAttributes(child));

  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
  );
  let node = walker.nextNode();
  while (node) {
    formatTextNode(node);
    node = walker.nextNode();
  }
};

export const installTextFormatting = (root: HTMLElement) => {
  formatElementText(root);

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        formatTextNode(mutation.target);
      } else if (
        mutation.type === "attributes" &&
        mutation.target instanceof Element
      ) {
        formatElementTextAttributes(mutation.target, mutation.attributeName);
      } else {
        mutation.addedNodes.forEach((addedNode) => {
          if (addedNode instanceof Element) formatElementText(addedNode);
          else if (addedNode.nodeType === Node.TEXT_NODE)
            formatTextNode(addedNode);
        });
      }
    }
  });

  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...textAttributes],
  });

  return () => observer.disconnect();
};

const formatElementTextAttributes = (
  element: Element,
  attributeName?: string | null,
) => {
  for (const attribute of textAttributes) {
    if (attributeName && attribute !== attributeName) continue;
    const value = element.getAttribute(attribute);
    if (value !== null) {
      const formatted = toTitleCase(value);
      if (value !== formatted) element.setAttribute(attribute, formatted);
    }
  }
};
