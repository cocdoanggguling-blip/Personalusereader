import { DeviceEventEmitter } from 'react-native';

import {
  getTranslationSettings,
  type TranslationSettings,
} from '@hooks/persisted/useTranslationSettings';
import NativeFile from '@modules/native-file';
import type {
  TaskProgressUpdater,
  TranslateChaptersTask,
} from '@services/backgroundTasks/contracts';
import { sleep } from '@utils/sleep';
import { NOVEL_STORAGE } from '@utils/Storages';
import { CHAPTER_TEXT_CHANGED } from './events';
import { translateHtml } from './translateHtml';

const RETRY_DELAY_MS = 5000;
/** A pause between chapters, so a free provider is not flooded. */
const CHAPTER_DELAY_MS = 500;
/** This many failures in a row mean the provider is down or refusing. */
const MAX_FAILURES_IN_A_ROW = 3;

const chapterFiles = (pluginId: string, novelId: number, chapterId: number) => {
  const folder = `${NOVEL_STORAGE}/${pluginId}/${novelId}/${chapterId}`;
  return {
    current: `${folder}/index.html`,
    original: `${folder}/original.html`,
  };
};

/**
 * Translates a downloaded chapter's file. The first translation keeps a copy
 * of the original, and every later one starts from that copy.
 */
const translateChapter = async (
  files: ReturnType<typeof chapterFiles>,
  settings: TranslationSettings,
) => {
  const hasOriginal = await NativeFile.exists(files.original);
  const html = await NativeFile.readFile(
    hasOriginal ? files.original : files.current,
  );
  const translated = await translateHtml(html, settings);
  if (!hasOriginal) {
    await NativeFile.writeFile(files.original, html);
  }
  await NativeFile.writeFile(files.current, translated);
};

export const translateChapters = async (
  { pluginId, novelId, chapters }: TranslateChaptersTask['data'],
  setMeta: TaskProgressUpdater,
) => {
  const settings = getTranslationSettings();
  const failures: string[] = [];
  let failuresInARow = 0;

  for (let index = 0; index < chapters.length; index++) {
    const { chapterId, chapterName } = chapters[index];
    setMeta(meta => ({
      ...meta,
      isRunning: true,
      progress: index / chapters.length,
      progressText: `${index + 1}/${chapters.length} · ${chapterName}`,
    }));

    const files = chapterFiles(pluginId, novelId, chapterId);
    try {
      try {
        await translateChapter(files, settings);
      } catch {
        await sleep(RETRY_DELAY_MS);
        await translateChapter(files, settings);
      }
      failuresInARow = 0;
      DeviceEventEmitter.emit(CHAPTER_TEXT_CHANGED, chapterId);
    } catch (error) {
      failures.push(
        `${chapterName}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      if (++failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        break;
      }
    }
    await sleep(CHAPTER_DELAY_MS);
  }

  setMeta(meta => ({ ...meta, progress: 1, isRunning: false }));

  if (failures.length) {
    throw new Error(
      `${failures.length} of ${chapters.length} chapters failed: ${failures[0]}`,
    );
  }
};

/** Puts the original text back and returns how many chapters had one. */
export const restoreChapters = async (
  pluginId: string,
  novelId: number,
  chapterIds: number[],
) => {
  let restored = 0;
  for (const chapterId of chapterIds) {
    const files = chapterFiles(pluginId, novelId, chapterId);
    if (await NativeFile.exists(files.original)) {
      await NativeFile.writeFile(
        files.current,
        await NativeFile.readFile(files.original),
      );
      await NativeFile.unlink(files.original);
      DeviceEventEmitter.emit(CHAPTER_TEXT_CHANGED, chapterId);
      restored++;
    }
  }
  return restored;
};
