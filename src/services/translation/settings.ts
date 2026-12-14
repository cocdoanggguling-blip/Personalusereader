import { getMMKVObject, MMKVStorage } from '@utils/mmkv/mmkv';

export type TranslationProvider =
  | 'google'
  | 'microsoft'
  | 'gemini-flash'
  | 'gemini-pro'
  | 'gemini-hydrogen';

export type DownloadMode = 'ask' | 'plain' | 'translate';

export interface TranslationSettings {
  provider: TranslationProvider;
  targetLanguage: string;
  downloadMode: DownloadMode;
}

export const TRANSLATION_SETTINGS = 'TRANSLATION_SETTINGS';
/** Kept apart from the settings so it can be left out of backups. */
export const TRANSLATION_GEMINI_API_KEY = 'TRANSLATION_GEMINI_API_KEY';

export const DEFAULT_TRANSLATION_SETTINGS: TranslationSettings = {
  provider: 'google',
  targetLanguage: 'id',
  downloadMode: 'ask',
};

export const TRANSLATION_PROVIDERS: {
  id: TranslationProvider;
  label: string;
}[] = [
  { id: 'google', label: 'Google Terjemahan (tanpa API key)' },
  { id: 'microsoft', label: 'Microsoft Translator (tanpa API key)' },
  { id: 'gemini-flash', label: 'Gemini Flash (latest)' },
  { id: 'gemini-pro', label: 'Gemini Pro (latest, berbayar)' },
  { id: 'gemini-hydrogen', label: 'Gemini 4 Hydrogen (gratis)' },
];

export const TRANSLATION_LANGUAGES = [
  { code: 'id', name: 'Indonesia', english: 'Indonesian' },
  { code: 'en', name: 'Inggris', english: 'English' },
  { code: 'ms', name: 'Melayu', english: 'Malay' },
  { code: 'ja', name: 'Jepang', english: 'Japanese' },
  { code: 'ko', name: 'Korea', english: 'Korean' },
  { code: 'zh-CN', name: 'Mandarin', english: 'Simplified Chinese' },
  { code: 'th', name: 'Thai', english: 'Thai' },
  { code: 'vi', name: 'Vietnam', english: 'Vietnamese' },
  { code: 'hi', name: 'Hindi', english: 'Hindi' },
  { code: 'ar', name: 'Arab', english: 'Arabic' },
  { code: 'es', name: 'Spanyol', english: 'Spanish' },
  { code: 'pt', name: 'Portugis', english: 'Portuguese' },
  { code: 'fr', name: 'Prancis', english: 'French' },
  { code: 'de', name: 'Jerman', english: 'German' },
  { code: 'ru', name: 'Rusia', english: 'Russian' },
];

export const getTranslationSettings = (): TranslationSettings => ({
  ...DEFAULT_TRANSLATION_SETTINGS,
  ...getMMKVObject<Partial<TranslationSettings>>(TRANSLATION_SETTINGS),
});

export const getGeminiApiKey = (): string =>
  MMKVStorage.getString(TRANSLATION_GEMINI_API_KEY)?.trim() ?? '';
