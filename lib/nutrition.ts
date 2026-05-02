import {
  ACTIVITY_MULTIPLIERS,
  type BodyProfile,
  type DailyAchievementStatus,
  type DailyTargets,
  type Goal,
} from '../types';

/**
 * Mifflin-St Jeor equation で BMR (Basal Metabolic Rate) を計算
 */
export function calcBMR(p: BodyProfile): number {
  const base = 10 * p.weight_kg + 6.25 * p.height_cm - 5 * p.age;
  return p.sex === 'male' ? base + 5 : base - 161;
}

/**
 * BMR × activity multiplier で TDEE (Total Daily Energy Expenditure) を計算
 */
export function calcTDEE(p: BodyProfile): number {
  return calcBMR(p) * ACTIVITY_MULTIPLIERS[p.activity_level];
}

/**
 * 目的に応じてカロリー目標を調整
 */
export function calcCalorieTarget(p: BodyProfile, goal: Goal): number {
  const tdee = calcTDEE(p);
  switch (goal) {
    case 'lose_weight':
      return Math.round(tdee - 400);
    case 'gain_muscle':
      return Math.round(tdee + 300);
    case 'maintain':
    case 'low_carb':
    case 'low_fat':
    case 'high_protein':
    default:
      return Math.round(tdee);
  }
}

/**
 * 目的に応じたPFC比率（%）
 */
function macroSplit(goal: Goal): { p: number; f: number; c: number } {
  switch (goal) {
    case 'lose_weight':
      return { p: 30, f: 25, c: 45 };
    case 'gain_muscle':
      return { p: 25, f: 25, c: 50 };
    case 'low_carb':
      return { p: 30, f: 40, c: 30 };
    case 'low_fat':
      return { p: 30, f: 15, c: 55 };
    case 'high_protein':
      return { p: 35, f: 25, c: 40 };
    case 'maintain':
    default:
      return { p: 25, f: 25, c: 50 };
  }
}

/**
 * 体型情報＋目的から1日の栄養目標を計算
 */
export function calcDailyTargets(p: BodyProfile, goal: Goal): DailyTargets {
  const calories = calcCalorieTarget(p, goal);
  const split = macroSplit(goal);
  return {
    calories_kcal: calories,
    protein_g: Math.round((calories * split.p) / 100 / 4),
    fat_g: Math.round((calories * split.f) / 100 / 9),
    carbs_g: Math.round((calories * split.c) / 100 / 4),
  };
}

/**
 * カロリー達成状況を判定
 * - on_target: 目標±15%以内
 * - over: +15%以上
 * - under: -15%以下
 * - no_data: 解析済み食事なし
 */
export function calcAchievementStatus(
  totalCalories: number,
  analyzedMealCount: number,
  targetCalories: number | null,
): DailyAchievementStatus {
  if (analyzedMealCount === 0 || !targetCalories) return 'no_data';
  const ratio = totalCalories / targetCalories;
  if (ratio < 0.85) return 'under';
  if (ratio > 1.15) return 'over';
  return 'on_target';
}

/**
 * YYYY-MM-DD 形式の日付キーへ変換
 */
export function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * dateKeyからその日の0時/翌日0時のmsを返す
 */
export function dayBoundsFromKey(dateKey: string): { start: number; end: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = new Date(y, m - 1, d).getTime();
  const end = new Date(y, m - 1, d + 1).getTime();
  return { start, end };
}

/**
 * 食事を記録した連続日数を計算。
 * 「今日 or 昨日」を起点に、隙間なく続いている日数を返す。
 * (今日まだ未記録なら、昨日からカウント開始 — これで「夜まだ撮ってない」状態でストリークが0にならない)
 */
export function calcStreak(mealDateKeys: string[]): number {
  if (mealDateKeys.length === 0) return 0;
  const days = new Set(mealDateKeys);
  const today = toDateKey(Date.now());
  const yesterday = toDateKey(Date.now() - 86400000);

  let cursor: string;
  if (days.has(today)) cursor = today;
  else if (days.has(yesterday)) cursor = yesterday;
  else return 0;

  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    const [y, m, d] = cursor.split('-').map(Number);
    const prev = new Date(y, m - 1, d - 1);
    cursor = toDateKey(prev.getTime());
  }
  return streak;
}
