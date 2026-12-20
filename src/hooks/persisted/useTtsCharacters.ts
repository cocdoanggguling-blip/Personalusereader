import { useMMKVObject } from 'react-native-mmkv';

export const TTS_CHARACTER_SETTINGS = 'TTS_CHARACTER_SETTINGS';

export interface TtsCharacter {
  id: string;
  name: string;
  aliases: string[];
  /** Absolute path of the photo copied into the app's own storage. */
  photoPath?: string;
}

/** Top-left corner of the photo frame, as fractions of the room it can move in. */
export interface TtsCharacterFramePosition {
  x: number;
  y: number;
}

export interface TtsCharacterSettings {
  showPhoto: boolean;
  characters: TtsCharacter[];
  framePosition?: TtsCharacterFramePosition;
}

const initialTtsCharacterSettings: TtsCharacterSettings = {
  showPhoto: true,
  characters: [],
};

export const useTtsCharacterSettings = () => {
  const [stored, setSettings] = useMMKVObject<TtsCharacterSettings>(
    TTS_CHARACTER_SETTINGS,
  );

  const setTtsCharacterSettings = (values: Partial<TtsCharacterSettings>) =>
    setSettings(current => ({
      ...initialTtsCharacterSettings,
      ...current,
      ...values,
    }));

  return {
    ...initialTtsCharacterSettings,
    ...stored,
    setTtsCharacterSettings,
  };
};
