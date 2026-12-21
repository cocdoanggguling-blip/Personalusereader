import { DomUtils, parseDocument } from 'htmlparser2';

import type { TranslationSettings } from '@hooks/persisted/useTranslationSettings';
import { translateTexts, type TranslationItem } from '.';

type ChapterDocument = ReturnType<typeof parseDocument>;
type ChapterNode = ChapterDocument['children'][number];
type TextNode = ChapterNode & { data: string };

const SKIP = new Set(['head', 'script', 'style', 'title', 'noscript', 'svg']);
const BLOCK = new Set(
  'p div li blockquote h1 h2 h3 h4 h5 h6 td th pre'.split(' '),
);

const collectText = (nodes: ChapterNode[], found: TextNode[]) => {
  for (const node of nodes) {
    // Checked by shape: this `domutils` does not export `isText` and friends.
    if (node.nodeType === 3 && 'data' in node) {
      if (/\p{L}/u.test(node.data)) {
        found.push(node);
      }
    } else if ('children' in node && !('name' in node && SKIP.has(node.name))) {
      collectText(node.children, found);
    }
  }
};

/** The block a text belongs to, or the text itself when it is in none. */
const blockOf = (node: TextNode): ChapterNode => {
  let current: ChapterNode['parent'] = node.parent;
  while (current && 'name' in current) {
    if (BLOCK.has(current.name)) {
      return current;
    }
    current = current.parent;
  }
  return node;
};

const escapeText = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Returns `html` with its text translated, either in place of the original or
 * below each paragraph, as the display setting says.
 */
export const translateHtml = async (
  html: string,
  settings: TranslationSettings,
) => {
  const document = parseDocument(html, { recognizeSelfClosing: true });
  const nodes: TextNode[] = [];
  collectText(document.children, nodes);

  const translations = new Map<number, string>();
  const items: TranslationItem[] = nodes.map((node, id) => [
    id,
    node.data.replace(/\s+/g, ' ').trim(),
  ]);
  await translateTexts(items, settings, pairs => {
    for (const [id, text] of pairs) {
      translations.set(id, text.trim());
    }
  });

  const below = new Map<ChapterNode, string[]>();
  nodes.forEach((node, id) => {
    const translation = translations.get(id);
    if (translation === undefined) {
      return;
    }
    if (settings.display === 'dual') {
      const block = blockOf(node);
      below.set(block, [...(below.get(block) ?? []), translation]);
    } else {
      // The spaces around the text belong to the markup, not the words.
      const before = node.data.match(/^\s*/)?.[0] ?? '';
      const after = node.data.match(/\s*$/)?.[0] ?? '';
      node.data = before + translation + after;
    }
  });

  // The reader styles `.ln-translation`, the same as its live translation.
  for (const [block, lines] of below) {
    const [element] = parseDocument(
      `<div class="ln-translation">${lines.map(escapeText).join('<br>')}</div>`,
    ).children;
    DomUtils.append(block, element);
  }

  return DomUtils.getOuterHTML(document, { encodeEntities: 'utf8' });
};
