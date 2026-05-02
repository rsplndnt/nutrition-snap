import * as React from 'react';
import { useEffect, useState } from 'react';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  getDailyTargets,
  listAllDailySummaries,
} from '../lib/db';
import { toDateKey } from '../lib/nutrition';
import { COLORS } from '../lib/colors';
import type { DailySummary } from '../types';

type WeekAvg = { p: number; f: number; c: number };

/**
 * 直近7日間の平均PFC摂取量と、目標との比較を積み上げ棒で可視化。
 * 上段: 実績（実際の摂取g）
 * 下段: 目標（目標値g）
 */
export function PFCStackedChart() {
  const [actual, setActual] = useState<WeekAvg | null>(null);
  const [target, setTarget] = useState<WeekAvg | null>(null);

  const load = useCallback(async () => {
    const t = await getDailyTargets();
    setTarget(t ? { p: t.protein_g, f: t.fat_g, c: t.carbs_g } : null);

    const summaries = await listAllDailySummaries();

    // 直近7日 (analyzed_count > 0) の平均
    const today = new Date();
    const recent: DailySummary[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const dk = toDateKey(d.getTime());
      const s = summaries.find((x) => x.date === dk);
      if (s && s.analyzed_count > 0) recent.push(s);
    }
    if (recent.length === 0) {
      setActual(null);
      return;
    }
    const sum = recent.reduce(
      (a, s) => ({
        p: a.p + s.totals.protein_g,
        f: a.f + s.totals.fat_g,
        c: a.c + s.totals.carbs_g,
      }),
      { p: 0, f: 0, c: 0 },
    );
    setActual({
      p: sum.p / recent.length,
      f: sum.f / recent.length,
      c: sum.c / recent.length,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!actual) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>直近7日のPFCバランス</Text>
        <Text style={styles.empty}>まだデータがありません</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>直近7日のPFCバランス（平均/日）</Text>
      <BarRow label="実績" data={actual} />
      {target && <BarRow label="目標" data={target} muted />}
      <View style={styles.legendRow}>
        <Legend color={COLORS.protein} label="たんぱく質" />
        <Legend color={COLORS.fat} label="脂質" />
        <Legend color={COLORS.carbs} label="炭水化物" />
      </View>
    </View>
  );
}

function BarRow({ label, data, muted }: { label: string; data: WeekAvg; muted?: boolean }) {
  // PFC合計g (kcal換算ではなくg比)
  const total = data.p + data.f + data.c;
  if (total === 0) return null;
  const pPct = (data.p / total) * 100;
  const fPct = (data.f / total) * 100;
  const cPct = (data.c / total) * 100;
  return (
    <View style={styles.barRow}>
      <Text style={[styles.barLabel, muted && styles.barLabelMuted]}>{label}</Text>
      <View style={[styles.bar, muted && styles.barMuted]}>
        <View
          style={[
            styles.barSeg,
            { width: `${pPct}%`, backgroundColor: muted ? `${COLORS.protein}66` : COLORS.protein },
          ]}
        >
          {pPct > 12 && <SegLabel text={`P ${Math.round(data.p)}`} />}
        </View>
        <View
          style={[
            styles.barSeg,
            { width: `${fPct}%`, backgroundColor: muted ? `${COLORS.fat}66` : COLORS.fat },
          ]}
        >
          {fPct > 12 && <SegLabel text={`F ${Math.round(data.f)}`} />}
        </View>
        <View
          style={[
            styles.barSeg,
            { width: `${cPct}%`, backgroundColor: muted ? `${COLORS.carbs}66` : COLORS.carbs },
          ]}
        >
          {cPct > 12 && <SegLabel text={`C ${Math.round(data.c)}`} />}
        </View>
      </View>
    </View>
  );
}

function SegLabel({ text }: { text: string }) {
  return <Text style={styles.segLabel}>{text}</Text>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  title: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  empty: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 16 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  barLabel: {
    width: 40,
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '600',
  },
  barLabelMuted: { color: COLORS.textSubtle, fontWeight: '500' },
  bar: {
    flex: 1,
    height: 26,
    flexDirection: 'row',
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#F5F5F5',
  },
  barMuted: { opacity: 0.85 },
  barSeg: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segLabel: { color: '#fff', fontSize: 10, fontWeight: '700' },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.divider,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  legendText: { fontSize: 11, color: COLORS.textSubtle },
});
