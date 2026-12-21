import { useMMKVObject } from 'react-native-mmkv';

export const TTS_CHARACTER_SETTINGS = 'TTS_CHARACTER_SETTINGS';

export interface TtsCharacter {
  id: string;
  name: string;
  aliases: string[];
  /** Absolute path of the photo copied into the app's own storage. */
  photoPath?: string;
  /** `false` keeps the photo from showing. Missing means on. */
  enabled?: boolean;
}

/** Top-left corner of the photo frame, as fractions of the room it can move in. */
export interface TtsCharacterFramePosition {
  x: number;
  y: number;
}

export const TTS_CHARACTER_FRAME_SIZE_MIN = 48;
export const TTS_CHARACTER_FRAME_SIZE_DEFAULT = 72;

export interface TtsCharacterSettings {
  showPhoto: boolean;
  characters: TtsCharacter[];
  framePosition?: TtsCharacterFramePosition;
  /** Side length of the square photo frame, in dp. */
  frameSize: number;
}

const initialTtsCharacterSettings: TtsCharacterSettings = {
  showPhoto: true,
  characters: [],
  frameSize: TTS_CHARACTER_FRAME_SIZE_DEFAULT,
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
