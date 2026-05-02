import { getApiKey } from './secure';
import { ensureJpegBase64 } from './imageUtils';
import { recordApiUsage } from './db';
import { MEAL_ANALYSIS_SYSTEM, chatSystemPrompt, dailySummaryPrompt } from './prompts';
import type { GeminiModel, DailyTargets, Goal, MealAnalysis } from '../types';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Gemini用JSONスキーマ (responseMimeType: application/json と組み合わせる)
// propertyOrdering で出力順を明示すると Gemini の出力安定度が上がる
const MEAL_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: '料理の総称、20文字以内 (例: 焼き鳥定食)',
    },
    items: {
      type: 'array',
      description: '含まれる料理・食材',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '料理名' },
          estimated_grams: { type: 'number', description: '推定g (写真から)' },
        },
        required: ['name'],
        propertyOrdering: ['name', 'estimated_grams'],
      },
    },
    calories_kcal: { type: 'number', description: '推定カロリー(kcal、整数)' },
    carbs_g: { type: 'number', description: '炭水化物(g、小数1桁)' },
    protein_g: { type: 'number', description: 'たんぱく質(g、小数1桁)' },
    fat_g: { type: 'number', description: '脂質(g、小数1桁)' },
    notes: { type: 'string', description: '気になる点があれば1文、なければ空文字' },
  },
  required: ['summary', 'items', 'calories_kcal', 'carbs_g', 'protein_g', 'fat_g'],
  propertyOrdering: [
    'summary',
    'items',
    'calories_kcal',
    'carbs_g',
    'protein_g',
    'fat_g',
    'notes',
  ],
};

export class GeminiApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
  }
}

// 既存コードとの互換性のためエイリアス
export const ClaudeApiError = GeminiApiError;

async function requireApiKey(): Promise<string> {
  const k = await getApiKey();
  if (!k) {
    throw new GeminiApiError('APIキーが設定されていません。設定画面で入力してください。');
  }
  return k;
}

async function callGemini(
  model: string,
  body: Record<string, unknown>,
  apiKey: string,
): Promise<any> {
  const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    let rawMessage = `Gemini API error ${res.status}`;
    try {
      const parsed = JSON.parse(errText);
      rawMessage = parsed?.error?.message ?? rawMessage;
    } catch {
      rawMessage = errText || rawMessage;
    }
    // 主要エラーを日本語化
    let userMessage = rawMessage;
    if (res.status === 429 || /quota|rate.?limit/i.test(rawMessage)) {
      // 1日の上限到達など
      const retryMatch = rawMessage.match(/retry in ([\d.]+)s/i);
      const retrySec = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) : null;
      const isFlash = model === 'gemini-2.5-flash';
      userMessage =
        '本日のAPI利用上限に達しました。' +
        (retrySec ? `\n\n約 ${Math.ceil(retrySec / 60)} 分後にお試しください。` : '') +
        (isFlash
          ? '\n\nヒント: 設定タブで「Gemini 2.5 Flash-Lite (最安)」に切り替えると、無料枠の上限が大きくなります。'
          : '');
    } else if (res.status === 401 || res.status === 403) {
      userMessage = 'APIキーが無効か、権限がありません。設定タブでキーを確認してください。';
    } else if (res.status === 400 && /API key/i.test(rawMessage)) {
      userMessage = 'APIキーが無効です。設定タブで正しいキーを入力してください。';
    } else if (res.status >= 500) {
      userMessage = 'Google AI のサーバーエラーです。しばらく待ってから再度お試しください。';
    }
    throw new GeminiApiError(userMessage, res.status);
  }

  const data = await res.json();
  // 使用量を記録 (失敗してもAPI処理は続行)
  const u = data?.usageMetadata;
  if (u) {
    recordApiUsage({
      model,
      input_tokens: u.promptTokenCount ?? 0,
      output_tokens: u.candidatesTokenCount ?? 0,
      cache_read_tokens: u.cachedContentTokenCount ?? 0,
      cache_creation_tokens: 0, // Geminiにはキャッシュ書込み概念が違うので0扱い
    }).catch((e) => console.warn('recordApiUsage failed', e));
    if (__DEV__) {
      console.log(
        `[Gemini ${model}] in=${u.promptTokenCount} out=${u.candidatesTokenCount} cache=${u.cachedContentTokenCount ?? 0}`,
      );
    }
  }
  // 安全フィルタでブロックされた場合
  if (data?.candidates?.[0]?.finishReason === 'SAFETY') {
    throw new GeminiApiError('安全フィルターによりブロックされました。');
  }
  return data;
}

function extractText(data: any): string {
  // 複数のpartsを連結 (Geminiはたまに分割して返す)
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
    .filter(Boolean)
    .join('');
}

/**
 * Geminiレスポンスから可能な限りJSONを取り出す。
 * - 前後のテキスト/コードフェンス(```json ... ```)を剥がす
 * - 最初の{から最後の}まで切り出す
 */
function parseJsonLoose<T>(text: string): T {
  if (!text) throw new GeminiApiError('AIから空の応答が返りました。');
  let cleaned = text.trim();
  // ```json ... ``` または ``` ... ``` を剥がす
  cleaned = cleaned.replace(/^```(?:json|JSON)?\s*\n?/, '').replace(/\s*```\s*$/, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // フォールバック: 最初の { から 最後の } を切り出してみる
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // fallthrough
      }
    }
    if (__DEV__) {
      console.warn('[Gemini] Failed to parse JSON response. Raw:', text);
    }
    const preview = text.slice(0, 120).replace(/\s+/g, ' ');
    throw new GeminiApiError(`解析結果が想定外の形式です: ${preview}...`);
  }
}

export async function analyzeMealPhoto(
  photoUri: string,
  model: GeminiModel = 'gemini-2.5-flash-lite',
  /** ユーザーによる料理名のヒント (再解析時に使う) */
  hint?: string,
): Promise<MealAnalysis> {
  const apiKey = await requireApiKey();
  const base64 = await ensureJpegBase64(photoUri);

  const userText = hint
    ? `この食事の写真を解析してください。\n\n【ユーザーの指定】料理名は「${hint}」です。\n` +
      `この情報を信頼して、その料理名で summary を返し、写真と組み合わせて栄養価を推定してください。\n` +
      `写真と明らかに食い違う場合のみ、ユーザー指定を優先しつつnotesに違和感を1文だけ記載。`
    : 'この食事の写真を解析してください。';

  const body = {
    systemInstruction: { parts: [{ text: MEAL_ANALYSIS_SYSTEM }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: userText },
          { inlineData: { mimeType: 'image/jpeg', data: base64 } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: MEAL_ANALYSIS_SCHEMA,
      temperature: 0.4,
      // 4096 まで上げる: thinking分も含むため余裕を持たせる
      maxOutputTokens: 4096,
      // Gemini 2.5系のthinkingを無効化 (visible出力が切れるのを防ぐ + 高速化)
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  const data = await callGemini(model, body, apiKey);
  const text = extractText(data);
  if (!text) throw new GeminiApiError('解析結果が取得できませんでした。');
  // finishReasonが MAX_TOKENS なら明示的にエラー
  const finishReason = data?.candidates?.[0]?.finishReason;
  if (finishReason === 'MAX_TOKENS') {
    throw new GeminiApiError('AIの応答が長すぎて途中で切れました。再度試してください。');
  }
  return parseJsonLoose<MealAnalysis>(text);
}

export async function generateDailyAiComment(
  totals: DailyTargets,
  targets: DailyTargets | null,
  goal: Goal | null,
  model: GeminiModel = 'gemini-2.5-flash-lite',
): Promise<string> {
  const apiKey = await requireApiKey();
  const targetsText = targets
    ? `目標: ${targets.calories_kcal}kcal / P${targets.protein_g}g / F${targets.fat_g}g / C${targets.carbs_g}g`
    : '目標値: 未設定';
  const totalsText = `今日の合計: ${totals.calories_kcal}kcal / P${totals.protein_g}g / F${totals.fat_g}g / C${totals.carbs_g}g`;

  const body = {
    systemInstruction: { parts: [{ text: dailySummaryPrompt(goal) }] },
    contents: [
      {
        role: 'user',
        parts: [{ text: `${targetsText}\n${totalsText}` }],
      },
    ],
    generationConfig: {
      temperature: 0.8,
      maxOutputTokens: 512,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  const data = await callGemini(model, body, apiKey);
  return extractText(data).trim() || 'コメントを取得できませんでした。';
}

export type ChatTurn = {
  role: 'user' | 'assistant';
  text: string;
  photoUri?: string | null;
};

export async function sendChatMessage(
  history: ChatTurn[],
  goal: Goal | null,
  model: GeminiModel = 'gemini-2.5-flash-lite',
): Promise<string> {
  const apiKey = await requireApiKey();

  // Geminiのrole規約: 'user' / 'model' (assistantではない)
  const contents = await Promise.all(
    history.map(async (turn) => {
      const parts: any[] = [];
      if (turn.photoUri) {
        const base64 = await ensureJpegBase64(turn.photoUri);
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: base64 } });
      }
      if (turn.text) parts.push({ text: turn.text });
      // 画像のみで本文無いケースの保険
      if (parts.length === 0) parts.push({ text: '' });
      return {
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    }),
  );

  const body = {
    systemInstruction: { parts: [{ text: chatSystemPrompt(goal) }] },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 2048,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  const data = await callGemini(model, body, apiKey);
  return extractText(data) || '応答を取得できませんでした。';
}
