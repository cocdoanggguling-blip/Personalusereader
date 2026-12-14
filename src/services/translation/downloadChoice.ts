import { getTranslationSettings } from './settings';

export interface DownloadChoice {
  translateTo?: string;
}

type Prompt = (resolve: (choice: DownloadChoice | null) => void) => void;

let prompt: Prompt | undefined;

export const registerDownloadPrompt = (next: Prompt) => {
  prompt = next;
  return () => {
    if (prompt === next) prompt = undefined;
  };
};

/** Runs `download` with the saved choice, or asks first. */
export const withDownloadChoice = <T>(
  download: (choice: DownloadChoice) => T,
): T | void => {
  const { downloadMode, targetLanguage } = getTranslationSettings();
  if (downloadMode === 'translate') {
    return download({ translateTo: targetLanguage });
  }
  if (downloadMode === 'plain' || !prompt) {
    return download({});
  }
  prompt(choice => {
    if (choice) download(choice);
  });
};
