/**
 * Nutrition Snap カラーパレット
 * 健康管理アプリらしい落ち着いた色味で統一。
 * - Primary: ティール（医療・清潔・自然）
 * - Status: 信号ライクだが彩度を抑えた優しいトーン
 */
export const COLORS = {
  // Primary
  primary: '#2A9D8F',
  primaryDark: '#1F756B',
  primaryTint: '#E8F4F2', // 薄背景
  primaryTintDeep: '#B8E0DA', // ボーダー等

  // Accent
  accent: '#F4A261', // テラコッタ

  // Status
  success: '#52B788', // 達成・OK
  successTint: '#E8F5EC',
  warning: '#F4A261', // 軽い警告 (accentと共通)
  warningTint: '#FDF1E5',
  danger: '#E76F51', // 警告・削除
  dangerTint: '#FCE7E0',
  info: '#3E92CC', // 不足など
  infoTint: '#E5F0F8',

  // Text
  text: '#264653',
  textSubtle: '#6B7C85',
  textMuted: '#9AA8AE',

  // Surface
  bg: '#F8FAF9',
  surface: '#FFFFFF',
  border: '#E4E9E7',
  divider: '#EEF2F1',

  // Macro colors (PFC)
  protein: '#5E60CE',
  fat: '#F4A261',
  carbs: '#52B788',

  // Chart palette (Digital Agency green sequential)
  chart: {
    g100: '#115A36', // 最濃
    g80: '#259D63',
    g60: '#51B883',
    g40: '#9BD4B5',
    g20: '#E6F5EC', // 最淡
    grid: '#E4E9E7',
    axis: '#9AA8AE',
    axisLabel: '#6B7C85',
    referenceLine: '#9AA8AE',
  },
} as const;
