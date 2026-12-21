import { useMMKVObject } from 'react-native-mmkv';
import { getMMKVObject } from '@utils/mmkv/mmkv';

export const TRANSLATION_SETTINGS = 'TRANSLATION_SETTINGS';

export type TranslationProvider = 'google' | 'microsoft' | 'ai';
export type TranslationDisplay = 'replace' | 'dual';

export interface TranslationSettings {
  provider: TranslationProvider;
  /** `auto`, or a language code from `LANGUAGES`. */
  sourceLang: string;
  targetLang: string;
  display: TranslationDisplay;
  autoTranslate: boolean;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiPrompt: string;
  aiTemperature: number;
}

export const DEFAULT_AI_PROMPT =
  'Translate the following novel text from {source} to {target}. Keep the tone, names and formatting natural.';

const initialTranslationSettings: TranslationSettings = {
  provider: 'google',
  sourceLang: 'auto',
  targetLang: 'id',
  display: 'replace',
  autoTranslate: false,
  aiBaseUrl: 'https://api.openai.com/v1',
  aiApiKey: '',
  aiModel: '',
  aiPrompt: DEFAULT_AI_PROMPT,
  aiTemperature: 0.3,
};

/** For code that runs outside React and needs the values as they are now. */
export const getTranslationSettings = (): TranslationSettings => ({
  ...initialTranslationSettings,
  ...getMMKVObject<TranslationSettings>(TRANSLATION_SETTINGS),
});

export const useTranslationSettings = () => {
  const [stored, setSettings] =
    useMMKVObject<TranslationSettings>(TRANSLATION_SETTINGS);

  const setTranslationSettings = (values: Partial<TranslationSettings>) =>
    setSettings(current => ({
      ...initialTranslationSettings,
      ...current,
      ...values,
    }));

  return {
    ...initialTranslationSettings,
    ...stored,
    setTranslationSettings,
  };
};
