import * as ImagePicker from 'expo-image-picker';
import { insertMeal, recomputeDailySummary } from './db';
import { persistPhoto } from './storage';
import { toDateKey } from './nutrition';
import { parseExifDateTimeOriginal } from './imageUtils';

export type ImportResult = {
  /** 取り込みに成功したmeal ID */
  importedIds: string[];
  /** エラーメッセージ */
  errors: string[];
  /** ユーザーが選択をキャンセルしたか */
  canceled: boolean;
};

/**
 * 写真ライブラリから複数枚をインポートし、daily_summaryを再計算する。
 * EXIFのDateTimeOriginalを優先して採用、なければ取込時刻を使う。
 */
export async function importFromLibrary(
  selectionLimit = 20,
): Promise<ImportResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: true,
    selectionLimit,
    exif: true,
  });
  if (result.canceled) {
    return { importedIds: [], errors: [], canceled: true };
  }

  const importedIds: string[] = [];
  const errors: string[] = [];
  const dirtyDates = new Set<string>();
  for (const asset of result.assets) {
    try {
      const persistedUri = await persistPhoto(asset.uri);
      const takenAt = parseExifDateTimeOriginal(asset.exif) ?? Date.now();
      const meal = await insertMeal(persistedUri, takenAt);
      importedIds.push(meal.id);
      dirtyDates.add(toDateKey(takenAt));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  for (const d of dirtyDates) {
    await recomputeDailySummary(d);
  }
  return { importedIds, errors, canceled: false };
}
