import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getUsageToday, getUsageThisMonth, type UsageStats } from '../lib/db';

function formatCost(usd: number): string {
  if (usd === 0) return '$0';
  if (usd < 0.001) return '< $0.001';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

function formatTokens(t: number): string {
  if (t < 1000) return `${t}`;
  if (t < 1_000_000) return `${(t / 1000).toFixed(1)}k`;
  return `${(t / 1_000_000).toFixed(2)}M`;
}

export function UsageCard() {
  const [today, setToday] = useState<UsageStats | null>(null);
  const [month, setMonth] = useState<UsageStats | null>(null);

  useEffect(() => {
    (async () => {
      setToday(await getUsageToday());
      setMonth(await getUsageThisMonth());
    })();
  }, []);

  return (
    <View>
      <View style={styles.row}>
        <Period label="今日" stats={today} />
        <View style={styles.divider} />
        <Period label="今月" stats={month} />
      </View>
      <View style={styles.hintBox}>
        <Ionicons name="information-circle-outline" size={12} color="#9AA8AE" />
        <Text style={styles.hintText}>
          概算です。正確な金額は{'\n'}
          Google AI Studio (aistudio.google.com) でご確認ください。
        </Text>
      </View>
    </View>
  );
}

function Period({ label, stats }: { label: string; stats: UsageStats | null }) {
  const cost = stats?.totalCostUsd ?? 0;
  const calls = stats?.callCount ?? 0;
  const inTokens = stats?.totalInputTokens ?? 0;
  const outTokens = stats?.totalOutputTokens ?? 0;
  return (
    <View style={styles.periodBox}>
      <Text style={styles.periodLabel}>{label}</Text>
      <Text style={styles.periodCost}>{formatCost(cost)}</Text>
      <Text style={styles.periodSub}>
        {calls}回 · 入力{formatTokens(inTokens)} / 出力{formatTokens(outTokens)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 4 },
  periodBox: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  periodLabel: { fontSize: 11, color: '#9AA8AE', fontWeight: '600' },
  periodCost: {
    fontSize: 22,
    fontWeight: '700',
    color: '#264653',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  periodSub: { fontSize: 10, color: '#9AA8AE', marginTop: 2 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: '#E4E9E7' },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 8,
    paddingHorizontal: 4,
  },
  hintText: { flex: 1, marginLeft: 4, color: '#9AA8AE', fontSize: 10, lineHeight: 14 },
});
