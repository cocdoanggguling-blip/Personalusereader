import { useCallback, useState } from 'react';

import { getChaptersByIds } from '@database/queries/ChapterQueries';
import type { NovelInfo } from '@database/types';
import { getTranslationSettings } from '@hooks/persisted/useTranslationSettings';
import { getString } from '@i18n/translations';
import { backgroundTasks } from '@services/backgroundTasks';
import { restoreChapters } from '@services/translate/chapterFiles';
import { isAiConfigured } from '@services/translate/providers';
import { getErrorMessage } from '@utils/error';
import { showToast } from '@utils/showToast';

/** Translating, or restoring, the downloaded chapters that are selected. */
export const useTranslateSelection = (
  novel: NovelInfo | undefined,
  selectedIds: number[],
  clearSelection: () => void,
) => {
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => setVisible(true), []);
  const dismiss = useCallback(() => setVisible(false), []);

  /** The selected chapters that have a file to work on. */
  const takeSelection = useCallback(async () => {
    const ids = selectedIds;
    setVisible(false);
    clearSelection();
    const rows = await getChaptersByIds(ids);
    return rows
      .filter(chapter => chapter.isDownloaded)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }, [clearSelection, selectedIds]);

  const translate = useCallback(async () => {
    const settings = getTranslationSettings();
    if (settings.provider === 'ai' && !isAiConfigured(settings)) {
      showToast(getString('translate.aiNotConfigured'));
      return;
    }
    try {
      const chapters = await takeSelection();
      if (!novel || !chapters.length) {
        showToast(getString('translate.nothingToTranslate'));
        return;
      }
      backgroundTasks.enqueue({
        name: 'TRANSLATE_CHAPTERS',
        data: {
          novelName: novel.name,
          novelId: novel.id,
          pluginId: novel.pluginId,
          chapters: chapters.map(chapter => ({
            chapterId: chapter.id,
            chapterName: chapter.name,
          })),
        },
      });
    } catch (error) {
      showToast(getErrorMessage(error));
    }
  }, [novel, takeSelection]);

  const restore = useCallback(async () => {
    try {
      const chapters = await takeSelection();
      if (!novel) {
        return;
      }
      const count = await restoreChapters(
        novel.pluginId,
        novel.id,
        chapters.map(chapter => chapter.id),
      );
      showToast(getString('translate.restored', { count }));
    } catch (error) {
      showToast(getErrorMessage(error));
    }
  }, [novel, takeSelection]);

  return { visible, open, dismiss, translate, restore };
};
