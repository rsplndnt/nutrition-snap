import * as React from 'react';
import { useEffect, useState } from 'react';
import { useCallback } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Line, Path, Circle, Text as SvgText } from 'react-native-svg';
import {
  getDailyTargets,
  listAllDailySummaries,
} from '../lib/db';
import { toDateKey } from '../lib/nutrition';
import { COLORS } from '../lib/colors';
import { METRIC_META, type Metric } from './MetricTabs';
import type { DailySummary, DailyTargets } from '../types';

const SCREEN_W = Dimensions.get('window').width;
const CHART_W = SCREEN_W - 64;
const CHART_H = 160;
const PADDING_TOP = 16;
const PADDING_BOTTOM = 28;
const PADDING_LEFT = 36;
const PADDING_RIGHT = 12;
const PLOT_W = CHART_W - PADDING_LEFT - PADDING_RIGHT;
const PLOT_H = CHART_H - PADDING_TOP - PADDING_BOTTOM;
const DAYS = 30;

type Point = { dateKey: string; value: number; hasData: boolean; index: number };

function getValue(s: DailySummary, m: Metric): number {
  switch (m) {
    case 'calories': return s.totals.calories_kcal;
    case 'protein': return s.totals.protein_g;
    case 'fat': return s.totals.fat_g;
    case 'carbs': return s.totals.carbs_g;
  }
}

function getTarget(t: DailyTargets, m: Metric): number {
  switch (m) {
    case 'calories': return t.calories_kcal;
    case 'protein': return t.protein_g;
    case 'fat': return t.fat_g;
    case 'carbs': return t.carbs_g;
  }
}

export function MonthlyTrendChart({ metric = 'calories' }: { metric?: Metric }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [allSummaries, setAllSummaries] = useState<DailySummary[]>([]);
  const [allTargets, setAllTargets] = useState<DailyTargets | null>(null);

  const load = useCallback(async () => {
    const t = await getDailyTargets();
    setAllTargets(t);
    const summaries = await listAllDailySummaries();
    setAllSummaries(summaries);
  }, []);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const summaryMap = new Map(allSummaries.map((s) => [s.date, s]));
    const today = new Date();
    const result: Point[] = [];
    for (let i = DAYS - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const dateKey = toDateKey(d.getTime());
      const s = summaryMap.get(dateKey);
      const hasData = !!s && s.analyzed_count > 0;
      result.push({
        dateKey,
        value: hasData ? getValue(s!, metric) : 0,
        hasData,
        index: DAYS - 1 - i,
      });
    }
    setPoints(result);
    setTarget(allTargets ? getTarget(allTargets, metric) : null);
  }, [allSummaries, allTargets, metric]);

  const meta = METRIC_META[metric];
  const isKcal = metric === 'calories';
  const dataPoints = points.filter((p) => p.hasData);
  const maxVal = Math.max(target ?? 0, ...dataPoints.map((p) => p.value), isKcal ? 1500 : 50);
  const step = isKcal ? 500 : metric === 'carbs' ? 50 : 20;
  const yMax = Math.ceil((maxVal * 1.15) / step) * step;

  const xOf = (idx: number) => PADDING_LEFT + (idx / (DAYS - 1)) * PLOT_W;
  const yOf = (val: number) => PADDING_TOP + PLOT_H * (1 - val / yMax);

  const segments: string[] = [];
  let currentSeg = '';
  for (const p of points) {
    if (p.hasData) {
      const cmd = currentSeg === '' ? 'M' : 'L';
      currentSeg += `${cmd}${xOf(p.index)},${yOf(p.value)} `;
    } else {
      if (currentSeg) {
        segments.push(currentSeg);
        currentSeg = '';
      }
    }
  }
  if (currentSeg) segments.push(currentSeg);

  const formatY = (v: number) => {
    if (isKcal) return v === 0 ? '0' : `${(v / 1000).toFixed(0)}k`;
    return `${v}`;
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>過去30日の{meta.label}</Text>
        {dataPoints.length > 0 && (
          <Text style={styles.recordCount}>{dataPoints.length}日分</Text>
        )}
      </View>

      <Svg width={CHART_W} height={CHART_H}>
        {[0, 0.5, 1].map((r, i) => {
          const y = PADDING_TOP + PLOT_H * (1 - r);
          const value = Math.round(yMax * r);
          return (
            <React.Fragment key={i}>
              <Line x1={PADDING_LEFT} y1={y} x2={CHART_W - PADDING_RIGHT} y2={y}
                stroke={COLORS.chart.grid} strokeWidth={1} />
              <SvgText x={PADDING_LEFT - 6} y={y + 3} fontSize="9"
                fill={COLORS.chart.axisLabel} textAnchor="end">
                {formatY(value)}
              </SvgText>
            </React.Fragment>
          );
        })}

        {target !== null && target <= yMax && (
          <Line
            x1={PADDING_LEFT} y1={yOf(target)}
            x2={CHART_W - PADDING_RIGHT} y2={yOf(target)}
            stroke={COLORS.chart.referenceLine} strokeWidth={1.5} strokeDasharray="4 4"
          />
        )}

        {segments.map((d, i) => (
          <Path key={i} d={d} fill="none" stroke={meta.color} strokeWidth={2}
            strokeLinejoin="round" strokeLinecap="round" />
        ))}

        {dataPoints.map((p) => (
          <Circle key={p.dateKey} cx={xOf(p.index)} cy={yOf(p.value)} r={2.5} fill={meta.color} />
        ))}

        {[0, Math.floor(DAYS / 2), DAYS - 1].map((idx) => {
          const p = points[idx];
          if (!p) return null;
          const date = new Date(p.dateKey);
          const label = idx === DAYS - 1 ? '今日' : `${date.getMonth() + 1}/${date.getDate()}`;
          return (
            <SvgText key={idx} x={xOf(idx)} y={CHART_H - 8} fontSize="10"
              fill={idx === DAYS - 1 ? COLORS.text : COLORS.chart.axisLabel}
              fontWeight={idx === DAYS - 1 ? '700' : '400'} textAnchor="middle">
              {label}
            </SvgText>
          );
        })}
      </Svg>

      {dataPoints.length === 0 && (
        <Text style={styles.emptyHint}>食事を解析するとここに30日推移が出ます</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  title: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  recordCount: { fontSize: 11, color: COLORS.textSubtle },
  emptyHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
  },
});
