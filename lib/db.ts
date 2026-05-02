import * as SQLite from 'expo-sqlite';
import type {
  Meal,
  ChatMessage,
  BodyProfile,
  DailyTargets,
  DailySummary,
  MealAnalysis,
} from '../types';
import { toDateKey, dayBoundsFromKey } from './nutrition';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('nutrition-snap.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS meals (
          id TEXT PRIMARY KEY,
          photo_uri TEXT NOT NULL,
          taken_at INTEGER NOT NULL,
          analysis_json TEXT,
          analyzed_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_meals_taken_at ON meals(taken_at DESC);

        CREATE TABLE IF NOT EXISTS chat_messages (
          id TEXT PRIMARY KEY,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          photo_uri TEXT,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chat_created_at ON chat_messages(created_at ASC);

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_summaries (
          date TEXT PRIMARY KEY,
          totals_json TEXT NOT NULL,
          meal_count INTEGER NOT NULL,
          analyzed_count INTEGER NOT NULL,
          ai_comment TEXT,
          ai_comment_generated_at INTEGER,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS api_usage (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          model TEXT NOT NULL,
          input_tokens INTEGER NOT NULL DEFAULT 0,
          output_tokens INTEGER NOT NULL DEFAULT 0,
          cache_read_tokens INTEGER NOT NULL DEFAULT 0,
          cache_creation_tokens INTEGER NOT NULL DEFAULT 0,
          cost_usd REAL NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_api_usage_date ON api_usage(date);
      `);
      return db;
    })();
  }
  return dbPromise;
}

function uuid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export async function insertMeal(photoUri: string, takenAt: number): Promise<Meal> {
  const db = await getDb();
  const id = uuid();
  await db.runAsync(
    'INSERT INTO meals (id, photo_uri, taken_at, analysis_json, analyzed_at) VALUES (?, ?, ?, NULL, NULL)',
    id,
    photoUri,
    takenAt,
  );
  return { id, photo_uri: photoUri, taken_at: takenAt, analysis_json: null, analyzed_at: null };
}

export async function listMeals(): Promise<Meal[]> {
  const db = await getDb();
  return await db.getAllAsync<Meal>('SELECT * FROM meals ORDER BY taken_at DESC');
}

export async function listUnanalyzedMealIds(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM meals WHERE analysis_json IS NULL ORDER BY taken_at ASC',
  );
  return rows.map((r) => r.id);
}

export async function getMeal(id: string): Promise<Meal | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Meal>('SELECT * FROM meals WHERE id = ?', id);
  return row ?? null;
}

export async function updateMealAnalysis(id: string, analysisJson: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE meals SET analysis_json = ?, analyzed_at = ? WHERE id = ?',
    analysisJson,
    Date.now(),
    id,
  );
}

export async function deleteMeal(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM meals WHERE id = ?', id);
}

export async function updateMealTakenAt(id: string, takenAt: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE meals SET taken_at = ? WHERE id = ?', takenAt, id);
}

export async function listMealsForDate(dateStartMs: number, dateEndMs: number): Promise<Meal[]> {
  const db = await getDb();
  return await db.getAllAsync<Meal>(
    'SELECT * FROM meals WHERE taken_at >= ? AND taken_at < ? ORDER BY taken_at ASC',
    dateStartMs,
    dateEndMs,
  );
}

export async function insertChatMessage(
  role: 'user' | 'assistant',
  content: string,
  photoUri: string | null,
): Promise<ChatMessage> {
  const db = await getDb();
  const id = uuid();
  const created_at = Date.now();
  await db.runAsync(
    'INSERT INTO chat_messages (id, role, content, photo_uri, created_at) VALUES (?, ?, ?, ?, ?)',
    id,
    role,
    content,
    photoUri,
    created_at,
  );
  return { id, role, content, photo_uri: photoUri, created_at };
}

export async function listChatMessages(limit = 200): Promise<ChatMessage[]> {
  const db = await getDb();
  return await db.getAllAsync<ChatMessage>(
    'SELECT * FROM chat_messages ORDER BY created_at ASC LIMIT ?',
    limit,
  );
}

export async function clearChat(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM chat_messages');
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    key,
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export async function getBodyProfile(): Promise<BodyProfile | null> {
  const v = await getSetting('body_profile');
  if (!v) return null;
  try {
    return JSON.parse(v) as BodyProfile;
  } catch {
    return null;
  }
}

export async function setBodyProfile(p: BodyProfile): Promise<void> {
  await setSetting('body_profile', JSON.stringify(p));
}

export async function getDailyTargets(): Promise<DailyTargets | null> {
  const v = await getSetting('daily_targets');
  if (!v) return null;
  try {
    return JSON.parse(v) as DailyTargets;
  } catch {
    return null;
  }
}

export async function setDailyTargets(t: DailyTargets): Promise<void> {
  await setSetting('daily_targets', JSON.stringify(t));
}

/**
 * 指定した日付の食事から栄養合計を集計してdaily_summariesにupsert。
 * AIコメントは別途。
 */
export async function recomputeDailySummary(dateKey: string): Promise<DailySummary> {
  const db = await getDb();
  const { start, end } = dayBoundsFromKey(dateKey);
  const meals = await db.getAllAsync<Meal>(
    'SELECT * FROM meals WHERE taken_at >= ? AND taken_at < ?',
    start,
    end,
  );
  let kcal = 0;
  let p = 0;
  let f = 0;
  let c = 0;
  let analyzed = 0;
  for (const m of meals) {
    if (!m.analysis_json) continue;
    try {
      const a = JSON.parse(m.analysis_json) as MealAnalysis;
      kcal += a.calories_kcal || 0;
      p += a.protein_g || 0;
      f += a.fat_g || 0;
      c += a.carbs_g || 0;
      analyzed++;
    } catch {
      // ignore broken json
    }
  }
  const totals: DailyTargets = {
    calories_kcal: Math.round(kcal),
    protein_g: Math.round(p * 10) / 10,
    fat_g: Math.round(f * 10) / 10,
    carbs_g: Math.round(c * 10) / 10,
  };
  const now = Date.now();

  // 既存の AI コメントは保持する (totals が変わったら無効化)
  const existing = await db.getFirstAsync<{
    ai_comment: string | null;
    ai_comment_generated_at: number | null;
    totals_json: string;
  }>(
    'SELECT ai_comment, ai_comment_generated_at, totals_json FROM daily_summaries WHERE date = ?',
    dateKey,
  );

  const totalsJsonNew = JSON.stringify(totals);
  // 浮動小数点の丸め誤差を吸収して比較 (kcalで±5kcal、PFCで±0.5g以内なら同じとみなす)
  let keepComment = false;
  if (existing) {
    try {
      const old = JSON.parse(existing.totals_json) as DailyTargets;
      keepComment =
        Math.abs(old.calories_kcal - totals.calories_kcal) <= 5 &&
        Math.abs(old.protein_g - totals.protein_g) <= 0.5 &&
        Math.abs(old.fat_g - totals.fat_g) <= 0.5 &&
        Math.abs(old.carbs_g - totals.carbs_g) <= 0.5;
    } catch {
      keepComment = false;
    }
  }
  const aiComment = keepComment ? existing?.ai_comment ?? null : null;
  const aiAt = keepComment ? existing?.ai_comment_generated_at ?? null : null;

  await db.runAsync(
    `INSERT INTO daily_summaries
     (date, totals_json, meal_count, analyzed_count, ai_comment, ai_comment_generated_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       totals_json = excluded.totals_json,
       meal_count = excluded.meal_count,
       analyzed_count = excluded.analyzed_count,
       ai_comment = excluded.ai_comment,
       ai_comment_generated_at = excluded.ai_comment_generated_at,
       updated_at = excluded.updated_at`,
    dateKey,
    totalsJsonNew,
    meals.length,
    analyzed,
    aiComment,
    aiAt,
    now,
  );

  return {
    date: dateKey,
    totals,
    meal_count: meals.length,
    analyzed_count: analyzed,
    ai_comment: aiComment,
    ai_comment_generated_at: aiAt,
    updated_at: now,
  };
}

export async function getDailySummary(dateKey: string): Promise<DailySummary | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    date: string;
    totals_json: string;
    meal_count: number;
    analyzed_count: number;
    ai_comment: string | null;
    ai_comment_generated_at: number | null;
    updated_at: number;
  }>('SELECT * FROM daily_summaries WHERE date = ?', dateKey);
  if (!row) return null;
  return {
    date: row.date,
    totals: JSON.parse(row.totals_json) as DailyTargets,
    meal_count: row.meal_count,
    analyzed_count: row.analyzed_count,
    ai_comment: row.ai_comment,
    ai_comment_generated_at: row.ai_comment_generated_at,
    updated_at: row.updated_at,
  };
}

export async function listAllDailySummaries(): Promise<DailySummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    date: string;
    totals_json: string;
    meal_count: number;
    analyzed_count: number;
    ai_comment: string | null;
    ai_comment_generated_at: number | null;
    updated_at: number;
  }>('SELECT * FROM daily_summaries ORDER BY date DESC');
  return rows.map((r) => ({
    date: r.date,
    totals: JSON.parse(r.totals_json) as DailyTargets,
    meal_count: r.meal_count,
    analyzed_count: r.analyzed_count,
    ai_comment: r.ai_comment,
    ai_comment_generated_at: r.ai_comment_generated_at,
    updated_at: r.updated_at,
  }));
}

export async function setDailyAiComment(
  dateKey: string,
  comment: string,
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync(
    'UPDATE daily_summaries SET ai_comment = ?, ai_comment_generated_at = ? WHERE date = ?',
    comment,
    now,
    dateKey,
  );
}

export async function listMealDateKeys(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ taken_at: number }>('SELECT taken_at FROM meals');
  const set = new Set<string>();
  for (const r of rows) set.add(toDateKey(r.taken_at));
  return Array.from(set);
}

/**
 * 既存のサマリをキャッシュから取得。なければ recompute して作成して返す。
 * 表示側コンポーネントから recompute を直接呼ばないために使う。
 * (mutator側 - insert/update/delete - で必ず recompute が走る前提)
 */
export async function getOrComputeDailySummary(
  dateKey: string,
): Promise<DailySummary | null> {
  const cached = await getDailySummary(dateKey);
  if (cached) return cached;
  return await recomputeDailySummary(dateKey);
}

// API使用量の記録 ----------------------------------------

// 価格 (USD per 1M tokens) — 2026年5月時点 (Google AI Pricing)
const PRICING: Record<string, { in: number; out: number; cacheRead: number; cacheWrite: number }> = {
  // Gemini 2.5系 (USD per 1M tokens)
  'gemini-2.5-flash': { in: 0.30, out: 2.50, cacheRead: 0.075, cacheWrite: 0 },
  'gemini-2.5-flash-lite': { in: 0.10, out: 0.40, cacheRead: 0.025, cacheWrite: 0 },
  'gemini-2.5-pro': { in: 1.25, out: 10.0, cacheRead: 0.31, cacheWrite: 0 },
};

export type UsageRecord = {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
};

function calcCost(r: UsageRecord): number {
  const p = PRICING[r.model] ?? PRICING['gemini-2.5-flash-lite'];
  return (
    (r.input_tokens * p.in +
      r.output_tokens * p.out +
      r.cache_read_tokens * p.cacheRead +
      r.cache_creation_tokens * p.cacheWrite) /
    1_000_000
  );
}

export async function recordApiUsage(r: UsageRecord): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const cost = calcCost(r);
  await db.runAsync(
    `INSERT INTO api_usage
     (date, model, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, cost_usd, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    toDateKey(now),
    r.model,
    r.input_tokens,
    r.output_tokens,
    r.cache_read_tokens,
    r.cache_creation_tokens,
    cost,
    now,
  );
}

export type UsageStats = {
  callCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheReadTokens: number;
  totalCostUsd: number;
};

async function aggregateUsage(whereClause: string, ...params: any[]): Promise<UsageStats> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    cnt: number;
    in_sum: number | null;
    out_sum: number | null;
    cache_sum: number | null;
    cost_sum: number | null;
  }>(
    `SELECT
       COUNT(*) AS cnt,
       SUM(input_tokens) AS in_sum,
       SUM(output_tokens) AS out_sum,
       SUM(cache_read_tokens) AS cache_sum,
       SUM(cost_usd) AS cost_sum
     FROM api_usage
     ${whereClause}`,
    ...params,
  );
  return {
    callCount: row?.cnt ?? 0,
    totalInputTokens: row?.in_sum ?? 0,
    totalOutputTokens: row?.out_sum ?? 0,
    totalCacheReadTokens: row?.cache_sum ?? 0,
    totalCostUsd: row?.cost_sum ?? 0,
  };
}

export async function getUsageToday(): Promise<UsageStats> {
  return await aggregateUsage('WHERE date = ?', toDateKey(Date.now()));
}

export async function getUsageThisMonth(): Promise<UsageStats> {
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-%`;
  return await aggregateUsage("WHERE date LIKE ?", monthPrefix);
}

export async function getUsageAllTime(): Promise<UsageStats> {
  return await aggregateUsage('');
}
