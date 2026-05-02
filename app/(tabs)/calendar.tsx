import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';

LocaleConfig.locales['ja'] = {
  monthNames: [
    '1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月',
  ],
  monthNamesShort: [
    '1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月',
  ],
  dayNames: ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'],
  dayNamesShort: ['日', '月', '火', '水', '木', '金', '土'],
  today: '今日',
};
LocaleConfig.defaultLocale = 'ja';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  getDailyTargets,
  listAllDailySummaries,
  listMealDateKeys,
  recomputeDailySummary,
} from '../../lib/db';
import { calcAchievementStatus } from '../../lib/nutrition';
import { calendarDayAdapter, type DayMeta } from '../../components/CalendarDay';
import { WeeklyCaloriesChart } from '../../components/WeeklyCaloriesChart';
import { PFCStackedChart } from '../../components/PFCStackedChart';
import { MonthlyTrendChart } from '../../components/MonthlyTrendChart';
import { MetricTabs, type Metric } from '../../components/MetricTabs';
import { COLORS } from '../../lib/colors';
import type { DailySummary, DailyTargets } from '../../types';

const STATUS_COLORS = {
  on_target: '#52B788',
  over: '#E76F51',
  under: '#3E92CC',
  no_data: '#bbb',
};

export default function CalendarScreen() {
  const [summaries, setSummaries] = useState<DailySummary[]>([]);
  const [targets, setTargets] = useState<DailyTargets | null>(null);
  const [metric, setMetric] = useState<Metric>('calories');
  const router = useRouter();

  const load = useCallback(async () => {
    const t = await getDailyTargets();
    setTargets(t);
    // 食事のある日付に対しサマリが未生成なら補完 (旧データのマイグレーション)
    const allMealDateKeys = await listMealDateKeys();
    const existing = await listAllDailySummaries();
    const existingDates = new Set(existing.map((s) => s.date));
    const missing = allMealDateKeys.filter((dk) => !existingDates.has(dk));
    for (const dk of missing) {
      await recomputeDailySummary(dk);
    }
    const list = missing.length > 0 ? await listAllDailySummaries() : existing;
    setSummaries(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const metaByDate: Record<string, DayMeta> = useMemo(() => {
    const map: Record<string, DayMeta> = {};
    for (const s of summaries) {
      const status = calcAchievementStatus(
        s.totals.calories_kcal,
        s.analyzed_count,
        targets?.calories_kcal ?? null,
      );
      map[s.date] = {
        mealCount: s.meal_count,
        analyzedCount: s.analyzed_count,
        status,
      };
    }
    return map;
  }, [summaries, targets]);

  const stats = useMemo(() => calcStats(summaries, targets), [summaries, targets]);

  const onDayPress = useCallback(
    (dateString: string) => {
      // データがある日のみ履歴へジャンプ (データなしは何もしない)
      const meta = metaByDate[dateString];
      if (meta && meta.mealCount > 0) {
        router.push({ pathname: '/(tabs)/history', params: { date: dateString } });
      }
    },
    [router, metaByDate],
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      {/* 統計カード */}
      <View style={styles.statsCard}>
        <View style={styles.statsRow}>
          <StatBox
            label="今週の平均"
            value={stats.weekAvg}
            unit="kcal/日"
            sub={`${stats.weekDays}日記録`}
          />
          <View style={styles.statsDivider} />
          <StatBox
            label="今月の平均"
            value={stats.monthAvg}
            unit="kcal/日"
            sub={`${stats.monthDays}日記録`}
          />
        </View>
        {targets && (
          <View style={[styles.statsRow, { marginTop: 8 }]}>
            <StatBox
              label="今週の達成率"
              value={stats.weekAchieveRate}
              unit="%"
              sub={`目標±15%`}
              accent={accentByPct(stats.weekAchieveRate)}
            />
            <View style={styles.statsDivider} />
            <StatBox
              label="今月の達成率"
              value={stats.monthAchieveRate}
              unit="%"
              sub={`目標±15%`}
              accent={accentByPct(stats.monthAchieveRate)}
            />
          </View>
        )}
      </View>

      {/* メトリクスタブ */}
      <View style={styles.chartGroup}>
        <MetricTabs value={metric} onChange={setMetric} />
        <WeeklyCaloriesChart metric={metric} />
        <View style={styles.chartDivider} />
        <MonthlyTrendChart metric={metric} />
      </View>

      {/* PFC積み上げグラフ (固定) */}
      <PFCStackedChart />

      {/* カレンダー本体 */}
      <View style={styles.calendarSection}>
        <Text style={styles.sectionTitle}>記録カレンダー</Text>
        <Calendar
          dayComponent={calendarDayAdapter(metaByDate, onDayPress)}
          enableSwipeMonths
          firstDay={0}
          theme={{
            calendarBackground: '#fff',
            todayTextColor: COLORS.primary,
            arrowColor: COLORS.primary,
            monthTextColor: COLORS.text,
            textMonthFontWeight: '700',
            textMonthFontSize: 16,
            textDayHeaderFontWeight: '600',
            textDayHeaderFontSize: 11,
            dayTextColor: COLORS.text,
          }}
        />
        <View style={styles.legend}>
          <Legend color={STATUS_COLORS.on_target} label="目標範囲" />
          <Legend color={STATUS_COLORS.over} label="オーバー" />
          <Legend color={STATUS_COLORS.under} label="不足" />
          <View style={styles.legendItem}>
            <View style={styles.legendBadge}>
              <Text style={styles.legendBadgeText}>!</Text>
            </View>
            <Text style={styles.legendText}>未解析あり</Text>
          </View>
        </View>
      </View>

      {!targets && (
        <View style={styles.warnBox}>
          <Text style={styles.warnText}>
            ⚠️ 設定タブで身体情報を入力すると、達成度の判定とグラフがより正確になります。
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function StatBox({
  label,
  value,
  unit,
  sub,
  accent,
}: {
  label: string;
  value: number | null;
  unit: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, accent ? { color: accent } : null]}>
        {value === null ? '—' : value.toLocaleString()}
        <Text style={styles.statUnit}> {unit}</Text>
      </Text>
      {sub && <Text style={styles.statSub}>{sub}</Text>}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function accentByPct(pct: number | null): string | undefined {
  if (pct === null) return undefined;
  if (pct >= 70) return COLORS.success;
  if (pct >= 40) return COLORS.warning;
  return COLORS.danger;
}

function calcStats(summaries: DailySummary[], targets: DailyTargets | null) {
  const oneDayMs = 86400000;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(today.getTime() - today.getDay() * oneDayMs);
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  const inRange = (s: DailySummary, from: Date) => {
    const d = new Date(s.date).getTime();
    return d >= from.getTime() && s.analyzed_count > 0;
  };
  const weekS = summaries.filter((s) => inRange(s, startOfWeek));
  const monthS = summaries.filter((s) => inRange(s, startOfMonth));

  const avg = (arr: DailySummary[]) =>
    arr.length === 0
      ? null
      : Math.round(arr.reduce((a, s) => a + s.totals.calories_kcal, 0) / arr.length);

  const achieveRate = (arr: DailySummary[]) => {
    if (!targets || arr.length === 0) return null;
    const ok = arr.filter(
      (s) =>
        calcAchievementStatus(s.totals.calories_kcal, s.analyzed_count, targets.calories_kcal) ===
        'on_target',
    ).length;
    return Math.round((ok / arr.length) * 100);
  };

  return {
    weekAvg: avg(weekS),
    monthAvg: avg(monthS),
    weekDays: weekS.length,
    monthDays: monthS.length,
    weekAchieveRate: achieveRate(weekS),
    monthAchieveRate: achieveRate(monthS),
  };
}

const styles = StyleSheet.create({
  statsCard: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  statsRow: { flexDirection: 'row', alignItems: 'stretch' },
  statsDivider: { width: StyleSheet.hairlineWidth, backgroundColor: COLORS.divider },
  statBox: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  statLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  statValue: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  statUnit: { fontSize: 11, color: COLORS.textMuted, fontWeight: '400' },
  statSub: { fontSize: 10, color: COLORS.textMuted, marginTop: 2 },

  chartGroup: { backgroundColor: '#fff', marginBottom: 8 },
  chartDivider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.divider },
  calendarSection: {
    backgroundColor: '#fff',
    paddingTop: 16,
    paddingBottom: 16,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
    paddingHorizontal: 16,
  },

  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 12,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  legendText: { fontSize: 11, color: COLORS.textSubtle },
  legendBadge: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.warning,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  legendBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', lineHeight: 10 },

  warnBox: {
    backgroundColor: '#FDF1E5',
    padding: 12,
    margin: 16,
    borderRadius: 8,
  },
  warnText: { fontSize: 12, color: '#6B7C85', lineHeight: 18 },
});
