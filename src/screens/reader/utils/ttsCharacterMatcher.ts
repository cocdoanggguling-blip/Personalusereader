import type { TtsCharacter } from '@hooks/persisted/useTtsCharacters';

const WORD_CHARACTER = '[\\p{L}\\p{N}_]';

// Scripts written without spaces have no word edge to match against.
const UNSPACED_SCRIPT =
  /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

const normalizeKey = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toLowerCase();

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const keyPattern = (key: string) => {
  const characters = Array.from(key);
  const before = UNSPACED_SCRIPT.test(characters[0])
    ? ''
    : `(?<!${WORD_CHARACTER})`;
  const after = UNSPACED_SCRIPT.test(characters[characters.length - 1])
    ? ''
    : `(?!${WORD_CHARACTER})`;
  return `${before}${key.split(' ').map(escapeRegExp).join('\\s+')}${after}`;
};

/** Splits comma-separated aliases, dropping blanks and repeats. */
export const parseTtsCharacterAliases = (input: string): string[] => {
  const seen = new Set<string>();
  return input
    .split(/[,，]/)
    .map(alias => alias.trim().replace(/\s+/g, ' '))
    .filter(alias => {
      const key = alias.toLowerCase();
      if (!alias || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
};

export type TtsCharacterDraftError =
  | { type: 'nameRequired' }
  | { type: 'nameTaken'; name: string };

/** A name or alias must be non-empty and unused by every other character. */
export const validateTtsCharacterDraft = (
  draft: Pick<TtsCharacter, 'id' | 'name' | 'aliases'>,
  characters: TtsCharacter[],
): TtsCharacterDraftError | null => {
  if (!normalizeKey(draft.name)) {
    return { type: 'nameRequired' };
  }
  const taken = new Set<string>();
  for (const other of characters) {
    if (other.id === draft.id) {
      continue;
    }
    for (const name of [other.name, ...other.aliases]) {
      taken.add(normalizeKey(name));
    }
  }
  const clash = [draft.name, ...draft.aliases].find(name =>
    taken.has(normalizeKey(name)),
  );
  return clash === undefined ? null : { type: 'nameTaken', name: clash };
};

export interface TtsCharacterMatcher {
  /** The character whose name or alias appears first in `text`. */
  findFirst(text: string): string | null;
}

/**
 * Compiles every character name and alias into one regex, so a paragraph is
 * checked with a single pass. Build it once per character list and reuse it.
 */
export const buildTtsCharacterMatcher = (
  characters: TtsCharacter[],
): TtsCharacterMatcher | null => {
  const owners = new Map<string, string>();
  for (const character of characters) {
    for (const name of [character.name, ...character.aliases]) {
      const key = normalizeKey(name);
      if (key && !owners.has(key)) {
        owners.set(key, character.id);
      }
    }
  }
  if (owners.size === 0) {
    return null;
  }

  // Longest first, so "Senior Lin" wins over "Lin" at the same position.
  const keys = Array.from(owners.keys()).sort((a, b) => b.length - a.length);
  let regex: RegExp;
  try {
    regex = new RegExp(keys.map(keyPattern).join('|'), 'giu');
  } catch {
    return null;
  }

  return {
    findFirst: text => {
      regex.lastIndex = 0;
      let match = regex.exec(text);
      while (match) {
        const owner = owners.get(normalizeKey(match[0]));
        if (owner) {
          return owner;
        }
        match = regex.exec(text);
      }
      return null;
    },
  };
};

/** Paragraphs without a match that the photo stays through before hiding. */
export const MISSES_BEFORE_HIDE = 2;

export interface TtsCharacterPresence {
  characterId: string | null;
  misses: number;
}

export const initialTtsCharacterPresence: TtsCharacterPresence = {
  characterId: null,
  misses: 0,
};

/**
 * A match shows its character. The photo then stays through one paragraph
 * without a match, and hides when the next one has none either.
 */
export const nextTtsCharacterPresence = (
  current: TtsCharacterPresence,
  matchedId: string | null,
): TtsCharacterPresence => {
  if (matchedId) {
    return { characterId: matchedId, misses: 0 };
  }
  if (!current.characterId) {
    return current;
  }
  const misses = current.misses + 1;
  return misses >= MISSES_BEFORE_HIDE
    ? initialTtsCharacterPresence
    : { characterId: current.characterId, misses };
};
