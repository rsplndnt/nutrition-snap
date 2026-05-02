import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DayProps } from 'react-native-calendars/src/calendar/day';
import { COLORS } from '../lib/colors';
import type { DailySummary } from '../types';

export type DayMeta = {
  /** 食事数 */
  mealCount: number;
  /** 解析済み数 */
  analyzedCount: number;
  /** カロリー目標達成度 */
  status: 'on_target' | 'over' | 'under' | 'no_data';
};

const STATUS_BG = {
  on_target: '#E6F5EC', // chart.g20 - 達成
  over: '#FCE7E0', // オーバー
  under: '#E5F0F8', // 不足
  no_data: 'transparent', // 記録なし — 日付だけ表示でシンプルに
};

const STATUS_DOT = {
  on_target: '#52B788',
  over: '#E76F51',
  under: '#3E92CC',
  no_data: 'transparent',
};

type Props = {
  date?: { dateString: string; day: number; month: number; year: number };
  state?: 'disabled' | 'today' | '' | 'selected' | 'inactive';
  meta?: DayMeta;
  onPress?: (dateString: string) => void;
};

export function CalendarDay({ date, state, meta, onPress }: Props) {
  if (!date) return <View style={styles.cell} />;
  const isToday = state === 'today';
  const isInactive = state === 'disabled' || state === 'inactive';
  const status = meta?.status ?? 'no_data';
  const hasUnanalyzed = !!meta && meta.analyzedCount < meta.mealCount;
  const hasAnyMeal = !!meta && meta.mealCount > 0;

  return (
    <Pressable
      onPress={() => onPress?.(date.dateString)}
      style={({ pressed }) => [styles.cell, pressed && { opacity: 0.6 }]}
    >
      <View
        style={[
          styles.dayBox,
          { backgroundColor: STATUS_BG[status] },
          isToday && styles.dayBoxToday,
        ]}
      >
        <Text
          style={[
            styles.dayNumber,
            isInactive && styles.dayNumberInactive,
            isToday && styles.dayNumberToday,
          ]}
        >
          {date.day}
        </Text>
        {/* ステータスドット */}
        {hasAnyMeal && status !== 'no_data' && (
          <View style={[styles.statusDot, { backgroundColor: STATUS_DOT[status] }]} />
        )}
        {/* 未解析バッジ (右上、件数表示) */}
        {hasUnanalyzed && (
          <View style={styles.unanalyzedBadge}>
            <Text style={styles.unanalyzedBadgeText}>
              {meta!.mealCount - meta!.analyzedCount}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const CELL_SIZE = 40;

const styles = StyleSheet.create({
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dayBoxToday: {
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  dayNumber: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  dayNumberInactive: { color: '#CCC' },
  dayNumberToday: { color: COLORS.primary, fontWeight: '700' },
  statusDot: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  unanalyzedBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: COLORS.warning,
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unanalyzedBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 12,
  },
});

// react-native-calendarsから渡されるpropsに合わせたアダプタ
export function calendarDayAdapter(
  metaByDate: Record<string, DayMeta>,
  onPress?: (dateString: string) => void,
) {
  return (props: DayProps & { date?: any }) => (
    <CalendarDay
      date={props.date}
      state={props.state as any}
      meta={props.date ? metaByDate[props.date.dateString] : undefined}
      onPress={onPress}
    />
  );
}
