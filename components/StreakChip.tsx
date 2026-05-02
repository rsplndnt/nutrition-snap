import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { listMealDateKeys } from '../lib/db';
import { calcStreak } from '../lib/nutrition';

type Props = {
  /** 表示スタイル: 'dark' = 黒背景白文字 (カメラ画面用) / 'light' = 白背景 (一般用) */
  variant?: 'dark' | 'light';
  style?: ViewStyle;
};

export function StreakChip({ variant = 'light', style }: Props) {
  const [streak, setStreak] = useState(0);

  const load = useCallback(async () => {
    const keys = await listMealDateKeys();
    setStreak(calcStreak(keys));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (streak === 0) return null;

  const isDark = variant === 'dark';
  const messageStyle = isDark ? styles.darkChip : styles.lightChip;
  const textColor = isDark ? '#fff' : '#264653';

  return (
    <View style={[messageStyle, style]}>
      <Text style={styles.fire}>🔥</Text>
      <Text style={[styles.streakNum, { color: textColor }]}>{streak}</Text>
      <Text style={[styles.streakLabel, { color: textColor }]}>日連続</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  darkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  lightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7E8',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFE0A8',
  },
  fire: { fontSize: 16, marginRight: 4 },
  streakNum: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  streakLabel: { fontSize: 12, marginLeft: 2, fontWeight: '600' },
});
