import { ChapterInfo, NovelInfo } from '@database/types';
import { backgroundTasks } from '@services/backgroundTasks';
import type { DownloadChapterTask } from '@services/backgroundTasks/contracts';
import { withDownloadChoice } from '@services/translation/downloadChoice';
import { useDownloadIndex } from './useBackgroundTasks';

export const DOWNLOAD_QUEUE = 'DOWNLOAD';
export const CHAPTER_DOWNLOADING = 'CHAPTER_DOWNLOADING';

export default function useDownload() {
  const { chapterIds: downloadingChapterIds, novelIds: downloadingNovelIds } =
    useDownloadIndex();

  const enqueueDownload = (data: DownloadChapterTask['data']) =>
    withDownloadChoice(choice =>
      backgroundTasks.enqueue({
        name: 'DOWNLOAD_CHAPTER',
        data: { ...data, ...choice },
      }),
    );
  const downloadChapter = (novel: NovelInfo, chapter: ChapterInfo) =>
    enqueueDownload({
      novelName: novel.name,
      novelId: novel.id,
      pluginId: novel.pluginId,
      chapters: [{ chapterId: chapter.id, chapterName: chapter.name }],
    });
  const downloadChapters = (
    novel: NovelInfo,
    chapters: Pick<ChapterInfo, 'id' | 'name'>[],
  ) =>
    enqueueDownload({
      novelName: novel.name,
      novelId: novel.id,
      pluginId: novel.pluginId,
      chapters: chapters.map(chapter => ({
        chapterId: chapter.id,
        chapterName: chapter.name,
      })),
    });
  const resumeDownload = () => backgroundTasks.resumeAll();

  const pauseDownload = () => backgroundTasks.pauseAll();

  const cancelDownload = () => backgroundTasks.cancelByType('DOWNLOAD_CHAPTER');

  return {
    downloadingChapterIds,
    downloadingNovelIds,
    resumeDownload,
    downloadChapter,
    downloadChapters,
    pauseDownload,
    cancelDownload,
    enqueueTasks: backgroundTasks.enqueue,
  };
}
