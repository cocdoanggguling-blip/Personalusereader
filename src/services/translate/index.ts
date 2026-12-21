import { createMMKV } from 'react-native-mmkv';
import type { TranslationSettings } from '@hooks/persisted/useTranslationSettings';
import { translateChunk } from './providers';

/** `[id, text]`: the id is the page's, and comes back with the translation. */
export type TranslationItem = [number, string];

const CHUNK_CHARS = 3000;
const CONCURRENCY = 3;

const cache = createMMKV({ id: 'translation-cache' });

/** cyrb53: a short, well spread string hash, enough for cache keys. */
const hash = (text: string) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

const cacheKey = (text: string, settings: TranslationSettings) =>
  hash(
    [
      settings.provider,
      settings.sourceLang,
      settings.targetLang,
      // What changes an AI's answer is part of the key; the other providers
      // answer the same way every time.
      settings.provider === 'ai'
        ? [settings.aiModel, settings.aiPrompt, settings.aiTemperature]
        : '',
      text,
    ].join('\u0000'),
  );

/**
 * Translates `items`, calling `onResult` with each batch as it is ready: the
 * saved ones at once, the rest chunk by chunk. Rejects with the provider's
 * error, after which no further batch is reported.
 */
export const translateTexts = async (
  items: TranslationItem[],
  settings: TranslationSettings,
  onResult: (translations: TranslationItem[]) => void,
) => {
  const saved: TranslationItem[] = [];
  const missing: TranslationItem[] = [];
  for (const [id, text] of items) {
    const translation = cache.getString(cacheKey(text, settings));
    (translation === undefined ? missing : saved).push([
      id,
      translation ?? text,
    ]);
  }
  if (saved.length) {
    onResult(saved);
  }

  const chunks: TranslationItem[][] = [];
  let chunk: TranslationItem[] = [];
  let size = 0;
  for (const item of missing) {
    if (chunk.length && size + item[1].length > CHUNK_CHARS) {
      chunks.push(chunk);
      chunk = [];
      size = 0;
    }
    chunk.push(item);
    size += item[1].length;
  }
  if (chunk.length) {
    chunks.push(chunk);
  }

  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < chunks.length && !failed) {
      const current = chunks[next++];
      try {
        const translations = await translateChunk(
          current.map(([, text]) => text),
          settings,
        );
        if (failed) {
          return;
        }
        onResult(
          current.map(([id, text], index) => {
            const translation = translations[index] ?? text;
            cache.set(cacheKey(text, settings), translation);
            return [id, translation];
          }),
        );
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, worker),
  );
};

export const getCacheSize = () => cache.getAllKeys().length;

export const clearCache = () => cache.clearAll();
