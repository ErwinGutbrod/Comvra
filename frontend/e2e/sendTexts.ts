/// <reference lib="dom" />

/**
 * Runs in the page before its scripts, so it can't use anything from outside. After each change, it
 * sends every new text to the test with `sendText`: also hidden ones, names for screen readers, and
 * those that last a moment, such as "Guardando…".
 */
export function sendTexts() {
  const attributes = [
    'aria-label',
    'aria-description',
    'aria-valuetext',
    'aria-roledescription',
    'title',
    'alt',
    'placeholder',
  ];
  const { sendText } = window as unknown as { sendText: (text: string) => void };
  const sent = new Set<string>();

  function send(text: string | null) {
    if (text?.trim() && !sent.has(text)) {
      sent.add(text);
      sendText(text);
    }
  }

  function read() {
    send(document.title);
    if (!document.body) {
      return;
    }
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      send(nodes.currentNode.nodeValue);
    }
    for (const attribute of attributes) {
      for (const element of document.body.querySelectorAll(`[${attribute}]`)) {
        send(element.getAttribute(attribute));
      }
    }
  }

  new MutationObserver(read).observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
}
