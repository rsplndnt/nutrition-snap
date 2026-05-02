import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import {
  deleteMeal,
  getMeal,
  getSetting,
  listMeals,
  listUnanalyzedMealIds,
  recomputeDailySummary,
  setSetting,
} from '../../lib/db';
import { deletePhotoFile } from '../../lib/storage';
import { toDateKey } from '../../lib/nutrition';
import { importFromLibrary } from '../../lib/import';
import { DailySummaryCard } from '../../components/DailySummaryCard';
import { BatchAnalyzeModal } from '../../components/BatchAnalyzeModal';
import { StreakChip } from '../../components/StreakChip';
import type { Meal } from '../../types';

type DaySection = { dateKey: string; dateLabel: string; meals: Meal[] };
type MonthGroup = {
  monthKey: string;
  monthLabel: string;
  isCurrent: boolean;
  totalPhotos: number;
  totalAnalyzed: number;
  days: DaySection[];
  thumbsPreview: string[];
};

function dayLabel(key: string) {
  const today = toDateKey(Date.now());
  const yesterday = toDateKey(Date.now() - 86400000);
  if (key === today) return '今日';
  if (key === yesterday) return '昨日';
  // 同じ年なら月日のみ表示
  const thisYear = new Date().getFullYear();
  const [y, m, d] = key.split('-');
  if (Number(y) === thisYear) return `${Number(m)}月${Number(d)}日`;
  return key.replace(/-/g, '/');
}

function monthLabel(monthKey: string) {
  const now = new Date();
  const [y, m] = monthKey.split('-').map(Number);
  if (y === now.getFullYear() && m === now.getMonth() + 1) return '今月';
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  if (y === lastMonthDate.getFullYear() && m === lastMonthDate.getMonth() + 1) return '先月';
  if (y === now.getFullYear()) return `${m}月`;
  return `${y}年${m}月`;
}

function buildMonthGroups(meals: Meal[]): MonthGroup[] {
  // 1. day別にまとめる
  const dayMap = new Map<string, Meal[]>();
  for (const m of meals) {
    const k = toDateKey(m.taken_at);
    if (!dayMap.has(k)) dayMap.set(k, []);
    dayMap.get(k)!.push(m);
  }

  // 2. month別にdayをまとめる
  const monthMap = new Map<string, DaySection[]>();
  for (const [dateKey, dayMeals] of dayMap.entries()) {
    const monthKey = dateKey.substring(0, 7); // YYYY-MM
    if (!monthMap.has(monthKey)) monthMap.set(monthKey, []);
    monthMap.get(monthKey)!.push({
      dateKey,
      dateLabel: dayLabel(dateKey),
      meals: dayMeals,
    });
  }

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // 3. 月キーを新しい順、各月内の日も新しい順にソート
  return Array.from(monthMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, days]) => {
      days.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      const allMealsInMonth = days.flatMap((d) => d.meals);
      return {
        monthKey,
        monthLabel: monthLabel(monthKey),
        isCurrent: monthKey === currentMonthKey,
        totalPhotos: allMealsInMonth.length,
        totalAnalyzed: allMealsInMonth.filter((m) => m.analysis_json).length,
        days,
        thumbsPreview: allMealsInMonth.slice(0, 4).map((m) => m.photo_uri),
      };
    });
}

export default function HistoryScreen() {
  const [monthGroups, setMonthGroups] = useState<MonthGroup[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [unanalyzedIds, setUnanalyzedIds] = useState<string[]>([]);
  const [batchVisible, setBatchVisible] = useState(false);
  const [batchSpecificIds, setBatchSpecificIds] = useState<string[] | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [showLongPressHint, setShowLongPressHint] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const router = useRouter();
  const navigation = useNavigation();
  const { date: focusDateParam } = useLocalSearchParams<{ date?: string }>();
  const listRef = useRef<FlatList<MonthGroup>>(null);

  const load = useCallback(async () => {
    const meals = await listMeals();
    const groups = buildMonthGroups(meals);
    setMonthGroups(groups);
    const unids = await listUnanalyzedMealIds();
    setUnanalyzedIds(unids);
    // 初回のみ: 今月のみ展開
    setExpandedMonths((prev) => {
      if (prev.size > 0) return prev;
      const initial = new Set<string>();
      for (const g of groups) if (g.isCurrent) initial.add(g.monthKey);
      // 今月がなければ最初の月を展開
      if (initial.size === 0 && groups.length > 0) initial.add(groups[0].monthKey);
      return initial;
    });
    // 長押し選択ヒント: 写真3枚以上 & まだ表示してない場合
    if (meals.length >= 3) {
      const seen = await getSetting('seen_longpress_hint');
      if (!seen) setShowLongPressHint(true);
    }
  }, []);

  const dismissLongPressHint = async () => {
    setShowLongPressHint(false);
    await setSetting('seen_longpress_hint', '1');
  };

  // カレンダーから date=YYYY-MM-DD で来たら、その月を展開してスクロール
  useEffect(() => {
    if (!focusDateParam || monthGroups.length === 0) return;
    const targetMonth = focusDateParam.substring(0, 7);
    const targetIndex = monthGroups.findIndex((g) => g.monthKey === targetMonth);
    if (targetIndex < 0) return;
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      next.add(targetMonth);
      return next;
    });
    // 展開アニメーション完了を待ってからスクロール
    const t = setTimeout(() => {
      listRef.current?.scrollToIndex({ index: targetIndex, animated: true });
    }, 200);
    return () => clearTimeout(t);
  }, [focusDateParam, monthGroups]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onImport = useCallback(async () => {
    if (importing) return;
    setImporting(true);
    try {
      const { importedIds, errors, canceled } = await importFromLibrary();
      if (canceled) return;
      await load();

      if (importedIds.length > 0) {
        Alert.alert(
          `${importedIds.length}枚を取り込みました`,
          'AIで栄養解析しますか?',
          [
            { text: 'あとで', style: 'cancel' },
            {
              text: 'いま解析',
              onPress: () => {
                setBatchSpecificIds(importedIds);
                setBatchVisible(true);
              },
            },
          ],
        );
      }
      if (errors.length > 0) {
        Alert.alert(
          '一部取り込めませんでした',
          `成功: ${importedIds.length}枚 / 失敗: ${errors.length}枚\n\n${errors[0]}`,
        );
      }
    } catch (e) {
      Alert.alert('エラー', e instanceof Error ? e.message : '取込に失敗しました');
    } finally {
      setImporting(false);
    }
  }, [importing, load]);

  // ヘッダー左にストリーク、右に「+」ボタン
  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => <StreakChip variant="light" style={{ marginLeft: 12 }} />,
      headerRight: () => (
        <Pressable
          onPress={onImport}
          disabled={importing || selectionMode}
          style={({ pressed }) => [
            styles.headerBtn,
            pressed && { opacity: 0.6 },
          ]}
          hitSlop={12}
        >
          <Ionicons
            name="add-circle"
            size={28}
            color={importing || selectionMode ? '#bbb' : '#2A9D8F'}
          />
        </Pressable>
      ),
    });
  }, [navigation, onImport, importing, selectionMode]);

  const toggleMonth = (monthKey: string) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthKey)) next.delete(monthKey);
      else next.add(monthKey);
      return next;
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const onCellPress = (id: string) => {
    if (selectionMode) toggleSelect(id);
    else router.push(`/photo/${id}`);
  };

  const onCellLongPress = (id: string) => {
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedIds(new Set([id]));
    }
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const onBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    Alert.alert(`${ids.length}件を削除`, '元に戻せません。よろしいですか?', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          const dirtyDates = new Set<string>();
          for (const id of ids) {
            const meal = await getMeal(id);
            if (meal) {
              await deletePhotoFile(meal.photo_uri);
              dirtyDates.add(toDateKey(meal.taken_at));
            }
            await deleteMeal(id);
          }
          for (const d of dirtyDates) await recomputeDailySummary(d);
          exitSelection();
          await load();
        },
      },
    ]);
  };

  const onSelectAll = () => {
    const allIds = new Set<string>();
    for (const g of monthGroups)
      for (const day of g.days)
        for (const meal of day.meals) allIds.add(meal.id);
    setSelectedIds(allIds);
  };

  if (monthGroups.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="restaurant-outline" size={48} color="#ccc" />
        <Text style={styles.emptyText}>まだ記録がありません</Text>
        <Text style={styles.emptyHint}>
          下の◯ボタンで撮影、または右上の + から取込
        </Text>
        <Pressable style={styles.emptyImportBtn} onPress={onImport} disabled={importing}>
          <Ionicons name="images" size={18} color="#fff" />
          <Text style={styles.emptyImportBtnText}>写真を取り込む</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {selectionMode ? (
        <View style={styles.selectionBar}>
          <Pressable onPress={exitSelection} style={styles.selectionBtn}>
            <Ionicons name="close" size={22} color="#444" />
          </Pressable>
          <Text style={styles.selectionTitle}>{selectedIds.size}件 選択中</Text>
          <Pressable onPress={onSelectAll} style={styles.selectionBtn}>
            <Text style={styles.selectionAllText}>全選択</Text>
          </Pressable>
          <Pressable
            onPress={onBulkDelete}
            style={styles.selectionBtn}
            disabled={selectedIds.size === 0}
          >
            <Ionicons
              name="trash"
              size={22}
              color={selectedIds.size === 0 ? '#ccc' : '#E76F51'}
            />
          </Pressable>
        </View>
      ) : (
        <>
          {showLongPressHint && (
            <Pressable style={styles.tipBar} onPress={dismissLongPressHint}>
              <Ionicons name="bulb-outline" size={14} color="#F4A261" />
              <Text style={styles.tipText}>
                写真を長押しで複数選択・一括削除ができます
              </Text>
              <Ionicons name="close" size={16} color="#9AA8AE" />
            </Pressable>
          )}
          {unanalyzedIds.length > 0 && (
            <Pressable
              style={styles.unanalyzedBar}
              onPress={() => {
                setBatchSpecificIds(null);
                setBatchVisible(true);
              }}
            >
              <Ionicons name="sparkles" size={16} color="#2A9D8F" />
              <Text style={styles.unanalyzedText}>
                未解析 {unanalyzedIds.length}件 — タップでまとめて解析
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#2A9D8F" />
            </Pressable>
          )}
        </>
      )}

      <FlatList
        ref={listRef}
        data={monthGroups}
        keyExtractor={(g) => g.monthKey}
        contentContainerStyle={{ paddingBottom: 100 }}
        onScrollToIndexFailed={(info) => {
          // 展開アニメーション中で高さが定まっていない場合のフォールバック
          setTimeout(() => {
            listRef.current?.scrollToIndex({
              index: info.index,
              animated: true,
            });
          }, 200);
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }} />
        }
        renderItem={({ item: month }) => {
          const expanded = expandedMonths.has(month.monthKey);
          return (
            <View style={styles.monthBlock}>
              <Pressable
                style={styles.monthHeader}
                onPress={() => toggleMonth(month.monthKey)}
                disabled={selectionMode}
              >
                <View style={styles.monthHeaderLeft}>
                  <Text style={styles.monthTitle}>{month.monthLabel}</Text>
                  <Text style={styles.monthSubtitle}>
                    {month.totalPhotos}枚 · {month.days.length}日
                    {month.totalAnalyzed < month.totalPhotos &&
                      ` · 未解析${month.totalPhotos - month.totalAnalyzed}`}
                  </Text>
                </View>
                {/* 折りたたみ時のサムネ列 */}
                {!expanded && (
                  <View style={styles.thumbStrip}>
                    {month.thumbsPreview.slice(0, 3).map((uri, i) => (
                      <Image
                        key={i}
                        source={{ uri }}
                        style={[styles.thumbStripItem, { right: i * 18 }]}
                        contentFit="cover"
                      />
                    ))}
                  </View>
                )}
                <Ionicons
                  name={expanded ? 'chevron-down' : 'chevron-forward'}
                  size={20}
                  color="#999"
                  style={{ marginLeft: 8 }}
                />
              </Pressable>

              {expanded &&
                month.days.map((day) => (
                  <View key={day.dateKey} style={{ marginBottom: 8 }}>
                    <Text style={styles.dayHeader}>{day.dateLabel}</Text>
                    {!selectionMode && (
                      <DailySummaryCard
                        key={`${day.dateKey}-${refreshKey}`}
                        dateKey={day.dateKey}
                      />
                    )}
                    <View style={styles.grid}>
                      {day.meals.map((meal) => {
                        const selected = selectedIds.has(meal.id);
                        return (
                          <Pressable
                            key={meal.id}
                            style={styles.cell}
                            onPress={() => onCellPress(meal.id)}
                            onLongPress={() => onCellLongPress(meal.id)}
                            delayLongPress={300}
                          >
                            <Image
                              source={{ uri: meal.photo_uri }}
                              style={[styles.thumb, selected && styles.thumbSelected]}
                              contentFit="cover"
                            />
                            <Text style={styles.timeLabel}>
                              {new Date(meal.taken_at).toLocaleTimeString('ja-JP', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Text>
                            {meal.analysis_json && !selectionMode && (
                              <View style={styles.analyzedDot} />
                            )}
                            {selectionMode && (
                              <View style={[styles.checkBox, selected && styles.checkBoxSelected]}>
                                {selected && (
                                  <Ionicons name="checkmark" size={16} color="#fff" />
                                )}
                              </View>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
            </View>
          );
        }}
      />
      <BatchAnalyzeModal
        visible={batchVisible}
        mealIds={batchSpecificIds ?? unanalyzedIds}
        onClose={() => {
          setBatchVisible(false);
          setBatchSpecificIds(null);
          setRefreshKey((k) => k + 1); // DailySummaryCardを強制再mount
          load();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { fontSize: 16, color: '#444', fontWeight: '600', marginTop: 12 },
  emptyHint: { fontSize: 14, color: '#888', marginTop: 8, textAlign: 'center' },
  emptyImportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A9D8F',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 24,
  },
  emptyImportBtnText: { color: '#fff', fontWeight: '700', marginLeft: 6 },

  headerBtn: { marginRight: 12 },

  monthBlock: { marginBottom: 4 },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#E4E9E7',
    marginTop: 8,
  },
  monthHeaderLeft: { flex: 1 },
  monthTitle: { fontSize: 18, fontWeight: '700', color: '#264653' },
  monthSubtitle: { fontSize: 12, color: '#6B7C85', marginTop: 2 },
  thumbStrip: {
    width: 64,
    height: 36,
    position: 'relative',
    marginRight: 4,
  },
  thumbStripItem: {
    position: 'absolute',
    top: 0,
    width: 36,
    height: 36,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: '#eee',
  },

  dayHeader: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7C85',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 4 },
  cell: { width: '33.333%', aspectRatio: 1, padding: 4, position: 'relative' },
  thumb: { flex: 1, borderRadius: 8, backgroundColor: '#eee' },
  thumbSelected: { opacity: 0.5 },
  timeLabel: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowRadius: 3,
  },
  analyzedDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2A9D8F',
  },
  checkBox: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxSelected: { backgroundColor: '#2A9D8F', borderColor: '#2A9D8F' },
  tipBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF1E5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4D9BC',
  },
  tipText: { flex: 1, marginLeft: 8, color: '#6B7C85', fontSize: 12 },
  unanalyzedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F4F2',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#B8E0DA',
  },
  unanalyzedText: { flex: 1, marginLeft: 8, color: '#2A9D8F', fontWeight: '600', fontSize: 14 },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  selectionBtn: { padding: 10, minWidth: 60, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  selectionTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: '#222', textAlign: 'center' },
  selectionAllText: { color: '#2A9D8F', fontSize: 14, fontWeight: '600' },
});
