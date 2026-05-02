import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../lib/colors';

export type Metric = 'calories' | 'protein' | 'fat' | 'carbs';

export const METRIC_META: Record<
  Metric,
  { label: string; unit: string; color: string }
> = {
  calories: { label: 'カロリー', unit: 'kcal', color: COLORS.chart.g80 },
  protein: { label: 'たんぱく質', unit: 'g', color: COLORS.protein },
  fat: { label: '脂質', unit: 'g', color: COLORS.fat },
  carbs: { label: '炭水化物', unit: 'g', color: COLORS.carbs },
};

const ORDER: Metric[] = ['calories', 'protein', 'fat', 'carbs'];

export function MetricTabs({
  value,
  onChange,
}: {
  value: Metric;
  onChange: (m: Metric) => void;
}) {
  return (
    <View style={styles.row}>
      {ORDER.map((m) => {
        const active = value === m;
        const meta = METRIC_META[m];
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            style={[
              styles.tab,
              active && { borderBottomColor: meta.color },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                active && { color: meta.color, fontWeight: '700' },
              ]}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.divider,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 12, color: COLORS.textSubtle, fontWeight: '500' },
});
