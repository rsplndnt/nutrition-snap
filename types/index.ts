export type Goal =
  | 'maintain'
  | 'lose_weight'
  | 'gain_muscle'
  | 'low_carb'
  | 'low_fat'
  | 'high_protein';

export const GOAL_LABELS: Record<Goal, string> = {
  maintain: '健康維持',
  lose_weight: '減量',
  gain_muscle: '増量・筋肥大',
  low_carb: '低糖質',
  low_fat: '低脂質',
  high_protein: '高たんぱく',
};

/** Google Gemini モデルID */
export type GeminiModel =
  | 'gemini-2.5-flash'
  | 'gemini-2.5-flash-lite'
  | 'gemini-2.5-pro';

export const MODEL_LABELS: Record<GeminiModel, string> = {
  'gemini-2.5-flash': 'Gemini 2.5 Flash（速い・安い・推奨）',
  'gemini-2.5-flash-lite': 'Gemini 2.5 Flash-Lite（最安）',
  'gemini-2.5-pro': 'Gemini 2.5 Pro（高精度）',
};

// 既存コードとの互換用エイリアス (徐々に GeminiModel に置き換える)
export type ClaudeModel = GeminiModel;

export type MealAnalysis = {
  summary: string;
  items: { name: string; estimated_grams?: number }[];
  calories_kcal: number;
  carbs_g: number;
  protein_g: number;
  fat_g: number;
  notes?: string;
};

export type Meal = {
  id: string;
  photo_uri: string;
  taken_at: number;
  analysis_json: string | null;
  analyzed_at: number | null;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  photo_uri: string | null;
  created_at: number;
};

export type Sex = 'male' | 'female';

export const SEX_LABELS: Record<Sex, string> = {
  male: '男性',
  female: '女性',
};

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'ほぼ運動なし（デスクワーク中心）',
  light: '週1〜3回の軽い運動',
  moderate: '週3〜5回の運動',
  active: '週6〜7回の運動',
  very_active: '激しい運動・肉体労働',
};

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export type BodyProfile = {
  height_cm: number;
  weight_kg: number;
  age: number;
  sex: Sex;
  activity_level: ActivityLevel;
};

export type DailyTargets = {
  calories_kcal: number;
  protein_g: number;
  fat_g: number;
  carbs_g: number;
};

export type DailySummary = {
  date: string; // 'YYYY-MM-DD'
  totals: DailyTargets;
  meal_count: number;
  analyzed_count: number;
  ai_comment: string | null;
  ai_comment_generated_at: number | null;
  updated_at: number;
};

export type DailyAchievementStatus = 'on_target' | 'over' | 'under' | 'no_data';
