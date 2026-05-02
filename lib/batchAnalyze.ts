import { analyzeMealPhoto, ClaudeApiError } from './claude';
import {
  getMeal,
  getSetting,
  recomputeDailySummary,
  updateMealAnalysis,
} from './db';
import { toDateKey } from './nutrition';
import type { ClaudeModel } from '../types';

export type BatchProgress = {
  total: number;
  done: number;
  succeeded: number;
  failed: number;
  currentId?: string;
};

export type BatchResult = {
  succeeded: number;
  failed: number;
  errors: string[];
};

/**
 * 指定したmeal IDを順次AI解析。各解析後にdaily_summaryを再計算。
 * onProgressで進捗を返す。
 */
export async function batchAnalyzeMeals(
  mealIds: string[],
  onProgress?: (p: BatchProgress) => void,
): Promise<BatchResult> {
  const model = ((await getSetting('model')) as ClaudeModel | null) ?? 'gemini-2.5-flash-lite';
  const total = mealIds.length;
  let done = 0;
  let succeeded = 0;
  let failed = 0;
  const errors: string[] = [];

  const dirtyDates = new Set<string>();

  for (const id of mealIds) {
    onProgress?.({ total, done, succeeded, failed, currentId: id });
    try {
      const meal = await getMeal(id);
      if (!meal) {
        failed++;
        errors.push(`${id}: 写真が見つかりません`);
      } else if (meal.analysis_json) {
        // 既に解析済み: スキップ
        succeeded++;
      } else {
        const result = await analyzeMealPhoto(meal.photo_uri, model);
        await updateMealAnalysis(meal.id, JSON.stringify(result));
        dirtyDates.add(toDateKey(meal.taken_at));
        succeeded++;
      }
    } catch (e) {
      failed++;
      const msg = e instanceof ClaudeApiError ? e.message : String(e);
      errors.push(msg);
      // APIキー未設定など致命的エラーなら早期終了
      if (e instanceof ClaudeApiError && e.message.includes('APIキー')) {
        done++;
        for (const d of dirtyDates) await recomputeDailySummary(d);
        onProgress?.({ total, done, succeeded, failed });
        return { succeeded, failed, errors };
      }
    }
    done++;
    onProgress?.({ total, done, succeeded, failed });
  }

  for (const d of dirtyDates) {
    await recomputeDailySummary(d);
  }

  return { succeeded, failed, errors };
}
