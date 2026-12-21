import { useEffect, useMemo, useRef, useState } from 'react';

import type { TtsPlaybackState, TtsProgress } from '@modules/nitro-tts';
import type { TtsCharacter } from '@hooks/persisted/useTtsCharacters';

import {
  buildTtsCharacterMatcher,
  initialTtsCharacterPresence,
  nextTtsCharacterPresence,
  type TtsCharacterPresence,
} from '../utils/ttsCharacterMatcher';

/** How long speech stays paused before the photo is hidden. */
const PAUSE_HIDE_DELAY_MS = 10_000;

interface UseTtsCharacterPresenceParams {
  characters: TtsCharacter[];
  enabled: boolean;
  state: TtsPlaybackState;
  progress: TtsProgress;
  queueRef: { readonly current: string[] };
}

/**
 * The character whose photo belongs on screen for the paragraph being read,
 * or `null` when no photo should show.
 */
export const useTtsCharacterPresence = ({
  characters,
  enabled,
  state,
  progress,
  queueRef,
}: UseTtsCharacterPresenceParams) => {
  const activeCharacters = useMemo(
    () => characters.filter(character => character.enabled !== false),
    [characters],
  );
  const matcher = useMemo(
    () => (enabled ? buildTtsCharacterMatcher(activeCharacters) : null),
    [activeCharacters, enabled],
  );
  const [presence, setPresence] = useState<TtsCharacterPresence>(
    initialTtsCharacterPresence,
  );
  // The paragraph already counted, so resuming on it is not a second miss.
  const evaluatedRef = useRef<string | null>(null);

  const stopped =
    state === 'idle' || state === 'completed' || state === 'error';

  useEffect(() => {
    if (!matcher || stopped) {
      evaluatedRef.current = null;
      setPresence(initialTtsCharacterPresence);
    }
  }, [matcher, stopped]);

  useEffect(() => {
    if (state !== 'paused') {
      return;
    }
    const timer = setTimeout(() => {
      evaluatedRef.current = null;
      setPresence(initialTtsCharacterPresence);
    }, PAUSE_HIDE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!matcher || state !== 'playing' || progress.total === 0) {
      return;
    }
    const text = queueRef.current[progress.index];
    if (text === undefined) {
      return;
    }
    const key = `${progress.index}:${text}`;
    if (evaluatedRef.current === key) {
      return;
    }
    evaluatedRef.current = key;
    const matchedId = matcher.findFirst(text);
    setPresence(current => nextTtsCharacterPresence(current, matchedId));
  }, [matcher, progress.index, progress.total, queueRef, state]);

  return useMemo(() => {
    if (!presence.characterId) {
      return null;
    }
    return (
      activeCharacters.find(
        character => character.id === presence.characterId,
      ) ?? null
    );
  }, [activeCharacters, presence.characterId]);
};
