import type { TranslationSettings } from '@hooks/persisted/useTranslationSettings';
import { getLanguageName } from './languages';

/** Sends a request and turns an error response into an `Error` with its message. */
const send = async (url: string, init: RequestInit = {}, timeoutMs = 30000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const body = (await response.text()).trim();
      let detail = body;
      try {
        const json = JSON.parse(body);
        detail = json.error?.message ?? json.message ?? body;
      } catch {
        // Not JSON: the raw body is the best detail there is.
      }
      throw new Error(`HTTP ${response.status} ${detail}`.trim().slice(0, 300));
    }
    return response;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('The request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const googleChunk = async (
  texts: string[],
  { sourceLang, targetLang }: TranslationSettings,
): Promise<string[]> => {
  const translate = async (text: string) => {
    const response = await send(
      `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${sourceLang}&tl=${targetLang}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: `q=${encodeURIComponent(text)}`,
      },
    );
    const parts = (await response.json())?.[0];
    if (!Array.isArray(parts)) {
      throw new Error('Unexpected reply from Google Translate');
    }
    return parts.map(part => part[0] ?? '').join('');
  };

  // One request for the whole chunk, one paragraph per line. If the lines do
  // not come back one for one, each paragraph is translated on its own.
  const lines = (await translate(texts.join('\n'))).split('\n');
  return lines.length === texts.length
    ? lines
    : Promise.all(texts.map(translate));
};

// Microsoft's Edge translate service turns away requests that do not look like
// they come from the browser.
const EDGE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

let microsoftToken: { value: string; expiresAt: number } | undefined;
let microsoftTokenRequest: Promise<string> | undefined;

const getMicrosoftToken = () => {
  if (microsoftToken && microsoftToken.expiresAt > Date.now()) {
    return Promise.resolve(microsoftToken.value);
  }
  // Chunks are translated in parallel; they all wait for the same request.
  if (!microsoftTokenRequest) {
    microsoftTokenRequest = send('https://edge.microsoft.com/translate/auth', {
      headers: { 'User-Agent': EDGE_USER_AGENT },
    })
      .then(async response => {
        const value = (await response.text()).trim().replace(/^"|"$/g, '');
        // The token lasts ten minutes.
        microsoftToken = { value, expiresAt: Date.now() + 8 * 60 * 1000 };
        return value;
      })
      .finally(() => {
        microsoftTokenRequest = undefined;
      });
  }
  return microsoftTokenRequest;
};

const microsoftCode = (code: string) =>
  code === 'zh-CN' ? 'zh-Hans' : code === 'zh-TW' ? 'zh-Hant' : code;

const microsoftChunk = async (
  texts: string[],
  settings: TranslationSettings,
  retry = true,
): Promise<string[]> => {
  const { sourceLang, targetLang } = settings;
  const from =
    sourceLang === 'auto' ? '' : `&from=${microsoftCode(sourceLang)}`;
  try {
    const response = await send(
      `https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&to=${microsoftCode(targetLang)}${from}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': EDGE_USER_AGENT,
          Authorization: `Bearer ${await getMicrosoftToken()}`,
        },
        body: JSON.stringify(texts.map(Text => ({ Text }))),
      },
    );
    const json = await response.json();
    return json.map((item: any) => item.translations[0].text);
  } catch (error) {
    if (retry && error instanceof Error && error.message.includes('HTTP 401')) {
      microsoftToken = undefined;
      return microsoftChunk(texts, settings, false);
    }
    throw error;
  }
};

// Gemini's OpenAI-compatible endpoint, so only an API key is needed.
const AI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';

const aiUrl = (path: string) => AI_BASE_URL + path;

const yandexSession = Array.from({ length: 32 }, () =>
  Math.floor(Math.random() * 16).toString(16),
).join('');

const yandexCode = (code: string) => (code.startsWith('zh') ? 'zh' : code);

// The endpoint Yandex's Android app uses: free, and it needs no key.
const yandexChunk = async (
  texts: string[],
  { sourceLang, targetLang }: TranslationSettings,
): Promise<string[]> => {
  const lang =
    sourceLang === 'auto'
      ? yandexCode(targetLang)
      : `${yandexCode(sourceLang)}-${yandexCode(targetLang)}`;
  const translate = async (items: string[]) => {
    const response = await send(
      `https://translate.yandex.net/api/v1/tr.json/translate?id=${yandexSession}-0-0&srv=android`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: [
          `lang=${lang}`,
          'format=text',
          ...items.map(item => `text=${encodeURIComponent(item)}`),
        ].join('&'),
      },
    );
    const json = await response.json();
    if (json?.code !== 200 || !Array.isArray(json.text)) {
      throw new Error(
        `HTTP ${json?.code ?? ''} ${json?.message ?? 'Unexpected reply from Yandex'}`.trim(),
      );
    }
    return json.text as string[];
  };

  const translations = await translate(texts);
  return translations.length === texts.length
    ? translations
    : Promise.all(texts.map(async text => (await translate([text])).join('')));
};

const aiHeaders = (settings: TranslationSettings): Record<string, string> => ({
  'Content-Type': 'application/json',
  ...(settings.aiApiKey.trim() && {
    Authorization: `Bearer ${settings.aiApiKey.trim()}`,
  }),
});

const AI_FORMAT_RULE =
  'The user sends a JSON array of strings. Reply with only a JSON array of strings: the translation of each item, in the same order and with the same number of items. No explanation, no code fences.';

/** The JSON array in a reply, or undefined when there is none. */
const parseArray = (reply: string) => {
  try {
    const array = JSON.parse(reply.match(/\[[\s\S]*\]/)?.[0] ?? '');
    return Array.isArray(array) && array.every(x => typeof x === 'string')
      ? (array as string[])
      : undefined;
  } catch {
    return undefined;
  }
};

const aiChunk = async (
  texts: string[],
  settings: TranslationSettings,
): Promise<string[]> => {
  const source =
    settings.sourceLang === 'auto'
      ? 'the original language'
      : getLanguageName(settings.sourceLang);
  const system = `${settings.aiPrompt
    .replaceAll('{source}', source)
    .replaceAll(
      '{target}',
      getLanguageName(settings.targetLang),
    )}\n\n${AI_FORMAT_RULE}`;

  const response = await send(
    aiUrl('/chat/completions'),
    {
      method: 'POST',
      headers: aiHeaders(settings),
      body: JSON.stringify({
        model: settings.aiModel.trim(),
        temperature: settings.aiTemperature,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(texts) },
        ],
      }),
    },
    120000,
  );
  const content = (await response.json()).choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new Error('The AI sent an empty reply');
  }
  // Some models put their reasoning in the reply.
  const reply = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const translations = parseArray(reply);

  if (translations?.length === texts.length) {
    return translations;
  }
  if (texts.length === 1) {
    return [translations ? translations.join('\n') : reply];
  }
  // The count did not match: translate each half separately, which narrows
  // down to the paragraphs the model gets wrong.
  const middle = Math.ceil(texts.length / 2);
  return [
    ...(await aiChunk(texts.slice(0, middle), settings)),
    ...(await aiChunk(texts.slice(middle), settings)),
  ];
};

export const translateChunk = (
  texts: string[],
  settings: TranslationSettings,
) => {
  switch (settings.provider) {
    case 'microsoft':
      return microsoftChunk(texts, settings);
    case 'yandex':
      return yandexChunk(texts, settings);
    case 'ai':
      return aiChunk(texts, settings);
    default:
      return googleChunk(texts, settings);
  }
};

export const isAiConfigured = (
  settings: TranslationSettings,
  needModel = true,
) => !!settings.aiApiKey.trim() && (!needModel || !!settings.aiModel.trim());

/** Ids of the models this API key can use to generate text. */
export const fetchAiModels = async (settings: TranslationSettings) => {
  const response = await send(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    { headers: { 'x-goog-api-key': settings.aiApiKey.trim() } },
  );
  const models: any[] = (await response.json()).models ?? [];
  return models
    .filter(model =>
      model.supportedGenerationMethods?.includes('generateContent'),
    )
    .map(model => String(model.name).replace(/^models\//, ''))
    .sort();
};

/** Translates a short sample and returns it, or throws the provider's error. */
export const testAiConnection = async (settings: TranslationSettings) =>
  (await aiChunk(['Hello, how are you?'], settings))[0];
