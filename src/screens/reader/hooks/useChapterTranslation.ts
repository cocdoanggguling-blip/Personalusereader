import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type WebView from 'react-native-webview';

import { getTranslationSettings } from '@hooks/persisted';
import { getString } from '@i18n/translations';
import { translateTexts, type TranslationItem } from '@services/translate';
import { showToast } from '@utils/showToast';

/**
 * Translates the chapter on screen. The page collects its text and posts it
 * back (`translate-collect`); the translations go into the page as they come.
 */
export default function useChapterTranslation(
  webViewRef: RefObject<WebView<object> | null>,
) {
  const [translated, setTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const translatedRef = useRef(false);
  /** Bumped whenever a translation is started, undone or made obsolete. */
  const runRef = useRef(0);

  const inject = useCallback(
    (script: string) =>
      webViewRef.current?.injectJavaScript(`${script}; true;`),
    [webViewRef],
  );

  const reset = useCallback(() => {
    runRef.current += 1;
    translatedRef.current = false;
    setTranslated(false);
    setTranslating(false);
  }, []);

  const restore = useCallback(() => {
    reset();
    inject('window.translator?.restore()');
  }, [inject, reset]);

  const start = useCallback(() => {
    runRef.current += 1;
    translatedRef.current = true;
    setTranslated(true);
    setTranslating(true);
    inject('window.translator?.collect()');
  }, [inject]);

  const onCollected = useCallback(
    async (items: TranslationItem[]) => {
      const run = runRef.current;
      if (!translatedRef.current) {
        return;
      }
      if (items.length === 0) {
        showToast(getString('translate.nothingToTranslate'));
        restore();
        return;
      }
      const settings = getTranslationSettings();
      try {
        await translateTexts(items, settings, pairs => {
          if (run === runRef.current) {
            inject(
              `window.translator?.apply(${JSON.stringify(pairs)}, ${JSON.stringify(settings.display)})`,
            );
          }
        });
        if (run === runRef.current) {
          setTranslating(false);
        }
      } catch (error) {
        if (run === runRef.current) {
          showToast(
            getString('translate.failed', {
              message: error instanceof Error ? error.message : String(error),
            }),
          );
          restore();
        }
      }
    },
    [inject, restore],
  );

  /** A new page or chapter is on screen, so what was translated is gone. */
  const onChapterShown = useCallback(() => {
    reset();
    inject('window.translator?.restore()');
    if (getTranslationSettings().autoTranslate) {
      start();
    }
  }, [inject, reset, start]);

  const toggle = useCallback(
    () => (translatedRef.current ? restore() : start()),
    [restore, start],
  );

  /** Stable, so the reader page is not re-rendered when `translated` changes. */
  const handlers = useMemo(
    () => ({ onCollected, onChapterShown }),
    [onCollected, onChapterShown],
  );

  return { translated, translating, toggle, handlers };
}

export type ChapterTranslationHandlers = ReturnType<
  typeof useChapterTranslation
>['handlers'];
