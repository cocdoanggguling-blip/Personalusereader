import * as cheerio from 'cheerio';
import { sleep } from '@utils/sleep';
import {
  getGeminiApiKey,
  TRANSLATION_LANGUAGES,
  TranslationProvider,
} from './settings';

const GEMINI_MODELS: Partial<Record<TranslationProvider, string>> = {
  'gemini-flash': 'gemini-flash-latest',
  'gemini-pro': 'gemini-pro-latest',
  'gemini-hydrogen': 'gemini-4-hydrogen',
};

// Few, small and spaced-out requests, so the free endpoints don't block us.
const FREE_LIMITS = { items: 40, chars: 3000, delayMs: 1000 };
const GEMINI_LIMITS = { items: 80, chars: 8000, delayMs: 6500 };

const REQUEST_TIMEOUT_MS = 90000;
const MAX_RETRIES = 3;

class HttpError extends Error {
  constructor(
    readonly httpStatus: number,
    detail: string,
  ) {
    super(`Terjemahan gagal (HTTP ${httpStatus}) ${detail}`);
  }
}

const requestJson = async (url: string, init: RequestInit): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new HttpError(response.status, detail.slice(0, 200));
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

const withRetry = async <T>(run: () => Promise<T>): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const status = error instanceof HttpError ? error.httpStatus : 0;
      // A bad key or request will not get better by asking again.
      const permanent = status >= 400 && status < 500 && status !== 429;
      if (permanent || attempt > MAX_RETRIES) throw error;
      await sleep((status === 429 ? 30000 : 3000) * attempt);
    }
  }
};

const translateWithGoogle = async (
  texts: string[],
  target: string,
): Promise<string[]> => {
  const data = await requestJson(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${target}&dt=t`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `q=${encodeURIComponent(texts.join('\n'))}`,
    },
  );
  return (data[0] as [string][])
    .map(part => part[0])
    .join('')
    .split('\n')
    .map(line => line.trim());
};

const translateWithMicrosoft = async (
  texts: string[],
  target: string,
): Promise<string[]> => {
  const to = target === 'zh-CN' ? 'zh-Hans' : target;
  const data = await requestJson(
    `https://edge.microsoft.com/translate/translatetext?from=&to=${to}&isEnterpriseClient=false`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(texts),
    },
  );
  return (data as { translations: { text: string }[] }[]).map(
    item => item.translations[0].text,
  );
};

const translateWithGemini = async (
  texts: string[],
  target: string,
  model: string,
): Promise<string[]> => {
  const language =
    TRANSLATION_LANGUAGES.find(item => item.code === target)?.english ?? target;
  const prompt =
    `Translate each string in this JSON array of novel text into natural ${language}. ` +
    'Keep the same order and the same number of items. ' +
    `Reply with a JSON array of strings only.\n${JSON.stringify(texts)}`;
  const data = await requestJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': getGeminiApiKey(),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    },
  );
  const candidate = data.candidates?.[0];
  const reply: string = (candidate?.content?.parts ?? [])
    .filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text ?? '')
    .join('');
  if (!reply) {
    throw new Error(
      `Gemini tidak memberi hasil (${
        data.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'kosong'
      })`,
    );
  }
  return (JSON.parse(reply) as unknown[]).map(String);
};

const splitLongText = (text: string, max: number): string[] => {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = Math.max(
      head.lastIndexOf('. '),
      head.lastIndexOf('。'),
      head.lastIndexOf(' '),
    );
    if (cut < max / 2) cut = max - 1;
    pieces.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  pieces.push(rest);
  return pieces;
};

export const translateTexts = async (
  texts: string[],
  provider: TranslationProvider,
  target: string,
): Promise<string[]> => {
  const model = GEMINI_MODELS[provider];
  if (model && !getGeminiApiKey()) {
    throw new Error('API key Gemini belum diisi (Pengaturan > Terjemahan)');
  }
  const limits = model ? GEMINI_LIMITS : FREE_LIMITS;
  const send = (batch: string[]) => {
    if (model) return translateWithGemini(batch, target, model);
    return provider === 'microsoft'
      ? translateWithMicrosoft(batch, target)
      : translateWithGoogle(batch, target);
  };

  const translateBatch = async (batch: string[]): Promise<string[]> => {
    const result = await withRetry(() => send(batch));
    await sleep(limits.delayMs);
    if (result.length === batch.length) return result;
    if (batch.length === 1) return [result.join(' ')];
    // Lines got merged or split: try again in smaller halves.
    const middle = Math.ceil(batch.length / 2);
    const first = await translateBatch(batch.slice(0, middle));
    return first.concat(await translateBatch(batch.slice(middle)));
  };

  const pieces = texts.map(text => splitLongText(text, limits.chars));
  const translated: string[] = [];
  let batch: string[] = [];
  let size = 0;
  for (const piece of pieces.flat()) {
    if (
      batch.length &&
      (batch.length >= limits.items || size + piece.length > limits.chars)
    ) {
      translated.push(...(await translateBatch(batch)));
      batch = [];
      size = 0;
    }
    batch.push(piece);
    size += piece.length;
  }
  if (batch.length) translated.push(...(await translateBatch(batch)));

  let next = 0;
  return pieces.map(parts =>
    translated.slice(next, (next += parts.length)).join(' '),
  );
};

interface HtmlNode {
  type: string;
  name?: string;
  data?: string;
  children?: HtmlNode[];
}

const BLOCK_TAGS = new Set(['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const INLINE_TAGS = new Set(
  'em i b strong span u s font small big sup sub mark'.split(' '),
);
const SKIPPED_TAGS = new Set(['script', 'style', 'noscript', 'code', 'pre']);
const HAS_WORDS = /[^\s\d.,!?;:'"*()[\]\-–—…~=_#<>/|]/;

const isInlineOnly = (node: HtmlNode): boolean =>
  (node.children ?? []).every(
    child =>
      child.type === 'text' ||
      child.type === 'comment' ||
      (INLINE_TAGS.has(child.name ?? '') && isInlineOnly(child)),
  );

export const translateHtml = async (
  html: string,
  provider: TranslationProvider,
  target: string,
): Promise<string> => {
  const $ = cheerio.load(html);
  const units: { text: string; apply: (translated: string) => void }[] = [];
  const add = (text: string, apply: (translated: string) => void) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (HAS_WORDS.test(clean)) units.push({ text: clean, apply });
  };

  const walk = (node: HtmlNode) => {
    if (node.type === 'text') {
      const data = node.data ?? '';
      const before = /^\s*/.exec(data)![0];
      const after = /\s*$/.exec(data)![0];
      add(data, translated => {
        node.data = before + translated + after;
      });
    } else if (SKIPPED_TAGS.has(node.name ?? '')) {
      return;
    } else if (BLOCK_TAGS.has(node.name ?? '') && isInlineOnly(node)) {
      // Translate the whole paragraph so sentences aren't cut at <em> etc.
      const element = $(node as never);
      add(element.text(), translated => {
        element.text(translated);
      });
    } else {
      node.children?.forEach(walk);
    }
  };
  walk($.root()[0] as unknown as HtmlNode);

  const translated = await translateTexts(
    units.map(unit => unit.text),
    provider,
    target,
  );
  units.forEach((unit, index) => unit.apply(translated[index]));
  return $.html();
};
