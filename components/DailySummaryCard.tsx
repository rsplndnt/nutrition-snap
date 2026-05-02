import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import {
  getOrComputeDailySummary,
  setDailyAiComment,
  getDailyTargets,
  getSetting,
} from '../lib/db';
import { getApiKey } from '../lib/secure';
import { generateDailyAiComment, ClaudeApiError } from '../lib/claude';
import { calcAchievementStatus } from '../lib/nutrition';
import type { DailySummary, DailyTargets, Goal, ClaudeModel } from '../types';

type Props = {
  dateKey: string;
  autoGenerateAi?: boolean;
};

const STATUS_META = {
  on_target: { color: '#52B788', bg: '#E8F5EC', label: '目標範囲内' },
  over: { color: '#E76F51', bg: '#FCE7E0', label: 'オーバー' },
  under: { color: '#3E92CC', bg: '#E5F0F8', label: '不足ぎみ' },
  no_data: { color: '#9E9E9E', bg: '#F5F5F5', label: '未解析' },
} as const;

export function DailySummaryCard({ dateKey, autoGenerateAi = true }: Props) {
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [targets, setTargets] = useState<DailyTargets | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // フォーカスごとにサマリ再取得 (解析後の戻りで未解析表示が残らないように)
  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        const t = await getDailyTargets();
        if (mounted) setTargets(t);
        const s = await getOrComputeDailySummary(dateKey);
        if (mounted) setSummary(s);
      })();
      return () => {
        mounted = false;
      };
    }, [dateKey]),
  );

  useEffect(() => {
    if (!autoGenerateAi || !summary || aiBusy || summary.ai_comment) return;
    if (summary.analyzed_count === 0) return;
    // APIキーがないなら自動生成しない (黙ってスキップ — エラー表示でうるさくしない)
    getApiKey().then((key) => {
      if (key) handleGenerateAi();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary?.date, summary?.analyzed_count, summary?.ai_comment, autoGenerateAi]);

  const handleGenerateAi = async () => {
    if (!summary || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const goal = ((await getSetting('goal')) as Goal | null) ?? null;
      const model = ((await getSetting('model')) as ClaudeModel | null) ?? 'gemini-2.5-flash-lite';
      const comment = await generateDailyAiComment(summary.totals, targets, goal, model);
      await setDailyAiComment(summary.date, comment);
      setSummary({ ...summary, ai_comment: comment, ai_comment_generated_at: Date.now() });
    } catch (e) {
      setAiError(e instanceof ClaudeApiError ? e.message : '生成に失敗しました');
    } finally {
      setAiBusy(false);
    }
  };

  if (!summary || summary.meal_count === 0) return null;

  const status = calcAchievementStatus(
    summary.totals.calories_kcal,
    summary.analyzed_count,
    targets?.calories_kcal ?? null,
  );
  const statusMeta = STATUS_META[status];

  const kcalPct = targets?.calories_kcal
    ? Math.round((summary.totals.calories_kcal / targets.calories_kcal) * 100)
    : null;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={styles.headerLabel}>今日の合計</Text>
        <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
          <View style={[styles.statusDot, { backgroundColor: statusMeta.color }]} />
          <Text style={[styles.statusText, { color: statusMeta.color }]}>{statusMeta.label}</Text>
        </View>
      </View>

      {summary.analyzed_count < summary.meal_count && (
        <View style={styles.unanalyzedBanner}>
          <Ionicons name="alert-circle" size={12} color="#F4A261" />
          <Text style={styles.unanalyzedText}>
            未解析が{summary.meal_count - summary.analyzed_count}件あります（数値は解析済みのみ）
          </Text>
        </View>
      )}

      {/* Hero: Calories */}
      <View style={styles.heroBlock}>
        <View style={styles.heroNumberRow}>
          <Text style={styles.heroNumber}>
            {summary.totals.calories_kcal.toLocaleString()}
          </Text>
          <Text style={styles.heroUnit}>kcal</Text>
        </View>
        {targets?.calories_kcal ? (
          <>
            <View style={styles.heroBarBg}>
              <View
                style={[
                  styles.heroBarFill,
                  { width: `${Math.min(100, kcalPct!)}%`, backgroundColor: barColorByPct(kcalPct) },
                ]}
              />
              {kcalPct! > 100 && (
                <View
                  style={[
                    styles.heroBarOver,
                    { width: `${Math.min(100, kcalPct! - 100)}%` },
                  ]}
                />
              )}
            </View>
            <View style={styles.heroFooter}>
              <Text style={styles.heroPercent}>{kcalPct}%</Text>
              <Text style={styles.heroTarget}>目標 {targets.calories_kcal.toLocaleString()} kcal</Text>
            </View>
          </>
        ) : (
          <Text style={styles.noTargetHint}>設定タブで身体情報を入力すると目標バーが出ます</Text>
        )}
      </View>

      {/* Macros */}
      <View style={styles.macrosBlock}>
        <MacroRow
          label="たんぱく質"
          value={summary.totals.protein_g}
          target={targets?.protein_g}
          color="#5E60CE"
        />
        <MacroRow
          label="脂質"
          value={summary.totals.fat_g}
          target={targets?.fat_g}
          color="#F4A261"
        />
        <MacroRow
          label="炭水化物"
          value={summary.totals.carbs_g}
          target={targets?.carbs_g}
          color="#52B788"
        />
      </View>

      {/* AI Comment */}
      {summary.ai_comment ? (
        <View style={styles.commentBox}>
          <Ionicons name="sparkles" size={14} color="#2A9D8F" style={{ marginTop: 2 }} />
          <Text style={styles.commentText}>{summary.ai_comment}</Text>
        </View>
      ) : aiBusy ? (
        <View style={styles.commentBox}>
          <ActivityIndicator size="small" color="#2A9D8F" />
          <Text style={styles.commentLoading}>AIがコメントを書いています...</Text>
        </View>
      ) : aiError ? (
        <Pressable onPress={handleGenerateAi} style={[styles.commentBox, { backgroundColor: '#FCE7E0' }]}>
          <Ionicons name="refresh" size={14} color="#E76F51" style={{ marginTop: 2 }} />
          <Text style={styles.commentErrorText}>{aiError}（タップで再試行）</Text>
        </Pressable>
      ) : summary.analyzed_count === 0 ? (
        <View style={styles.commentBox}>
          <Ionicons name="information-circle" size={14} color="#888" style={{ marginTop: 2 }} />
          <Text style={styles.commentLoading}>食事を解析するとAIコメントが付きます</Text>
        </View>
      ) : null}
    </View>
  );
}

function MacroRow({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target?: number;
  color: string;
}) {
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : null;
  return (
    <View style={styles.macroRow}>
      <View style={styles.macroLabelRow}>
        <Text style={styles.macroLabel}>{label}</Text>
        <Text style={styles.macroValueText}>
          <Text style={styles.macroValueNum}>{value.toLocaleString()}</Text>
          {target && <Text style={styles.macroTargetText}> / {target} g</Text>}
        </Text>
      </View>
      <View style={styles.macroBarBg}>
        <View
          style={[
            styles.macroBarFill,
            { width: pct !== null ? `${pct}%` : '0%', backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

function barColorByPct(pct: number | null): string {
  if (pct === null) return '#ccc';
  if (pct < 50) return '#B8D4E8';
  if (pct <= 115) return '#52B788';
  return '#E76F51';
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 16,
    padding: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerLabel: { fontSize: 13, fontWeight: '700', color: '#666', letterSpacing: 0.3 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  statusText: { fontSize: 11, fontWeight: '700' },
  unanalyzedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF1E5',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    marginTop: 6,
  },
  unanalyzedText: { fontSize: 11, color: '#D08A4F', marginLeft: 4 },

  heroBlock: { marginTop: 16, alignItems: 'center' },
  heroNumberRow: { flexDirection: 'row', alignItems: 'baseline' },
  heroNumber: {
    fontSize: 48,
    fontWeight: '800',
    color: '#222',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: { fontSize: 16, color: '#888', marginLeft: 6, fontWeight: '600' },
  heroBarBg: {
    width: '100%',
    height: 10,
    backgroundColor: '#F0F0F0',
    borderRadius: 5,
    marginTop: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  heroBarFill: { height: 10, borderRadius: 5 },
  heroBarOver: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 10,
    backgroundColor: '#E76F51',
    opacity: 0.3,
    borderRadius: 5,
  },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginTop: 6,
  },
  heroPercent: { fontSize: 13, fontWeight: '700', color: '#444' },
  heroTarget: { fontSize: 13, color: '#888' },
  noTargetHint: { fontSize: 12, color: '#aaa', marginTop: 8, textAlign: 'center' },

  macrosBlock: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#F2F2F2' },
  macroRow: { marginBottom: 14 },
  macroLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  macroLabel: { fontSize: 14, color: '#444', fontWeight: '600' },
  macroValueText: { fontSize: 14 },
  macroValueNum: { color: '#222', fontWeight: '700', fontVariant: ['tabular-nums'] },
  macroTargetText: { color: '#999' },
  macroBarBg: {
    height: 6,
    backgroundColor: '#F0F0F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  macroBarFill: { height: 6, borderRadius: 3 },

  commentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    backgroundColor: '#EFF7F5',
    borderRadius: 10,
    marginTop: 8,
  },
  commentText: { flex: 1, marginLeft: 8, color: '#444', fontSize: 14, lineHeight: 21 },
  commentLoading: { marginLeft: 8, color: '#888', fontSize: 13 },
  commentErrorText: { flex: 1, marginLeft: 8, color: '#E76F51', fontSize: 12 },
});
