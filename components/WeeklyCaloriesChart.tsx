import * as React from 'react';
import { useEffect, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  getDailyTargets,
  listAllDailySummaries,
} from '../lib/db';
import { toDateKey } from '../lib/nutrition';
import { COLORS } from '../lib/colors';
import { METRIC_META, type Metric } from './MetricTabs';
import type { DailySummary, DailyTargets } from '../types';

type DayData = {
  dateKey: string;
  label: string;
  isToday: boolean;
  value: number;
  hasData: boolean;
};

const SCREEN_W = Dimensions.get('window').width;
const CHART_W = SCREEN_W - 64;
const CHART_H = 160;
const PADDING_TOP = 16;
const PADDING_BOTTOM = 24;
const PADDING_LEFT = 36;
const PADDING_RIGHT = 8;
const PLOT_W = CHART_W - PADDING_LEFT - PADDING_RIGHT;
const PLOT_H = CHART_H - PADDING_TOP - PADDING_BOTTOM;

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

export function WeeklyCaloriesChart({ metric = 'calories' }: { metric?: Metric }) {
  const [data, setData] = useState<DayData[]>([]);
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

  // metricやsummariesが変わったら再構築
  useEffect(() => {
    const summaryMap = new Map(allSummaries.map((s) => [s.date, s]));
    const today = new Date();
    const days: DayData[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const dateKey = toDateKey(d.getTime());
      const summary = summaryMap.get(dateKey);
      days.push({
        dateKey,
        label: ['日', '月', '火', '水', '木', '金', '土'][d.getDay()],
        isToday: i === 0,
        value: summary && summary.analyzed_count > 0 ? getValue(summary, metric) : 0,
        hasData: !!summary && summary.analyzed_count > 0,
      });
    }
    setData(days);
    setTarget(allTargets ? getTarget(allTargets, metric) : null);
  }, [allSummaries, allTargets, metric]);

  const meta = METRIC_META[metric];
  const isKcal = metric === 'calories';

  // Y軸最大値
  const maxVal = Math.max(target ?? 0, ...data.map((d) => d.value), isKcal ? 1500 : 50);
  const step = isKcal ? 500 : metric === 'carbs' ? 50 : 20;
  const yMax = Math.ceil((maxVal * 1.15) / step) * step;
  const barCol = PLOT_W / data.length;
  const barWidth = barCol * 0.6;
  const barGap = barCol * 0.4;

  const formatY = (v: number) => {
    if (isKcal) return v === 0 ? '0' : `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return `${v}`;
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>
          過去7日の{meta.label}
        </Text>
        {target !== null && (
          <View style={styles.legend}>
            <View style={[styles.legendDash, { backgroundColor: COLORS.chart.referenceLine }]} />
            <Text style={styles.legendText}>目標 {target.toLocaleString()}{meta.unit}</Text>
          </View>
        )}
      </View>

      <Svg width={CHART_W} height={CHART_H}>
        {[0, 0.25, 0.5, 0.75, 1].map((r, i) => {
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
            x1={PADDING_LEFT} y1={PADDING_TOP + PLOT_H * (1 - target / yMax)}
            x2={CHART_W - PADDING_RIGHT} y2={PADDING_TOP + PLOT_H * (1 - target / yMax)}
            stroke={COLORS.chart.referenceLine} strokeWidth={1.5} strokeDasharray="4 4"
          />
        )}

        {data.map((d, i) => {
          const x = PADDING_LEFT + barCol * i + barGap / 2;
          const h = d.hasData ? Math.max(2, (d.value / yMax) * PLOT_H) : 0;
          const y = PADDING_TOP + PLOT_H - h;
          const fill = !d.hasData
            ? COLORS.chart.g20
            : target !== null && d.value > target * 1.15
              ? COLORS.danger
              : target !== null && d.value < target * 0.85
                ? `${meta.color}80`
                : meta.color;
          return (
            <React.Fragment key={d.dateKey}>
              {!d.hasData ? (
                <Rect x={x} y={PADDING_TOP + PLOT_H - 6}
                  width={barWidth} height={6} fill={COLORS.chart.g20} rx={2} />
              ) : (
                <Rect x={x} y={y} width={barWidth} height={h} fill={fill} rx={3} />
              )}
              <SvgText
                x={x + barWidth / 2} y={CHART_H - 8} fontSize="11"
                fill={d.isToday ? COLORS.text : COLORS.chart.axisLabel}
                fontWeight={d.isToday ? '700' : '400'} textAnchor="middle"
              >
                {d.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>

      {data.every((d) => !d.hasData) && (
        <Text style={styles.emptyHint}>食事を解析するとここにグラフが表示されます</Text>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  legend: { flexDirection: 'row', alignItems: 'center' },
  legendDash: { width: 16, height: 1.5, marginRight: 4 },
  legendText: { fontSize: 11, color: COLORS.textSubtle },
  emptyHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
  },
});
