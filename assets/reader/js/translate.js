// Chapter translation. The app asks for the page's text (`collect`), translates
// it and sends the result back (`apply`), so the page is never reloaded and
// keeps its reading position.
window.translator = new (function () {
  /** id -> { node, original, translated } for each text node handed out. */
  const entries = new Map();
  /** Block -> the element that shows its translation below it (dual mode). */
  const dualBlocks = new Map();
  let nextId = 0;

  const BLOCK = 'p, div, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, pre';
  const SKIP = 'script, style, noscript, .ln-translation';

  const style = document.createElement('style');
  style.textContent = `.ln-translation {
    white-space: pre-line;
    opacity: 0.85;
    margin: 0.2em 0 1em;
    padding-inline-start: 0.6em;
    border-inline-start: 2px solid var(--theme-primary);
  }`;
  document.head.appendChild(style);

  /** Posts `[id, text]` for every text node that has letters in it. */
  this.collect = () => {
    for (const [id, entry] of entries) {
      if (!entry.node.isConnected) entries.delete(id);
    }
    const tracked = new Set([...entries.values()].map(entry => entry.node));
    const items = [];
    const walker = document.createTreeWalker(
      reader.chapterElement,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.replace(/\s+/g, ' ').trim();
      if (
        tracked.has(node) ||
        !/\p{L}/u.test(text) ||
        node.parentElement.closest(SKIP)
      ) {
        continue;
      }
      entries.set(nextId, { node, original: node.nodeValue });
      items.push([nextId++, text]);
    }
    reader.post({ type: 'translate-collect', data: items });
  };

  const showBelow = (id, entry) => {
    const block = entry.node.parentElement.closest(BLOCK) || entry.node.parentElement;
    let view = dualBlocks.get(block);
    if (!view) {
      view = { element: document.createElement('div'), lines: new Map() };
      view.element.className = 'ln-translation';
      block.after(view.element);
      dualBlocks.set(block, view);
    }
    view.lines.set(id, entry.translated);
    view.element.textContent = [...view.lines]
      .sort((a, b) => a[0] - b[0])
      .map(line => line[1])
      .join('\n');
  };

  /** `pairs` is `[id, translation]`; `display` is `replace` or `dual`. */
  this.apply = (pairs, display) => {
    for (const [id, text] of pairs) {
      const entry = entries.get(id);
      if (!entry || !entry.node.isConnected || typeof text !== 'string') {
        continue;
      }
      entry.translated = text.trim();
      if (display === 'dual') {
        showBelow(id, entry);
      } else {
        // The spaces around the text belong to the markup, not the words.
        entry.node.nodeValue =
          entry.original.match(/^\s*/)[0] +
          entry.translated +
          entry.original.match(/\s*$/)[0];
      }
    }
  };

  /** Puts the original text back. Late `apply` calls then find nothing. */
  this.restore = () => {
    for (const { node, original } of entries.values()) {
      if (node.isConnected) node.nodeValue = original;
    }
    for (const { element } of dualBlocks.values()) element.remove();
    entries.clear();
    dualBlocks.clear();
  };
})();
