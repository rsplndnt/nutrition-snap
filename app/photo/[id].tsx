import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  deleteMeal,
  getMeal,
  getSetting,
  updateMealAnalysis,
  updateMealTakenAt,
  recomputeDailySummary,
} from '../../lib/db';
import { deletePhotoFile } from '../../lib/storage';
import { analyzeMealPhoto, ClaudeApiError } from '../../lib/claude';
import { toDateKey } from '../../lib/nutrition';
import { getApiKey } from '../../lib/secure';
import { DateEditModal } from '../../components/DateEditModal';
import { EditFoodNameModal } from '../../components/EditFoodNameModal';
import type { ClaudeModel, Meal, MealAnalysis } from '../../types';

export default function PhotoDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'notfound'>('loading');
  const [analyzing, setAnalyzing] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [editNameVisible, setEditNameVisible] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(true);

  useEffect(() => {
    if (!id) {
      setLoadStatus('notfound');
      return;
    }
    getMeal(id).then((m) => {
      if (m) {
        setMeal(m);
        setLoadStatus('ready');
      } else {
        setLoadStatus('notfound');
      }
    });
    getApiKey().then((k) => setHasApiKey(!!k));
  }, [id]);

  if (loadStatus === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (loadStatus === 'notfound' || !meal) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={48} color="#bbb" />
        <Text style={styles.notfoundText}>この記録は見つかりませんでした</Text>
        <Text style={styles.notfoundHint}>削除済みの可能性があります</Text>
        <Pressable style={styles.notfoundBtn} onPress={() => router.back()}>
          <Text style={styles.notfoundBtnText}>戻る</Text>
        </Pressable>
      </View>
    );
  }

  const analysis: MealAnalysis | null = meal.analysis_json
    ? (JSON.parse(meal.analysis_json) as MealAnalysis)
    : null;

  const onAnalyze = async () => {
    if (analyzing) return;
    if (!hasApiKey) {
      Alert.alert('APIキーが未登録です', '設定タブからAPIキーを登録してください。', [
        { text: 'OK' },
      ]);
      return;
    }
    setAnalyzing(true);
    try {
      const model = ((await getSetting('model')) as ClaudeModel | null) ?? 'gemini-2.5-flash-lite';
      const result = await analyzeMealPhoto(meal.photo_uri, model);
      await updateMealAnalysis(meal.id, JSON.stringify(result));
      await recomputeDailySummary(toDateKey(meal.taken_at));
      const updated = await getMeal(meal.id);
      setMeal(updated);
    } catch (e) {
      const msg = e instanceof ClaudeApiError ? e.message : '解析に失敗しました';
      Alert.alert('エラー', msg);
    } finally {
      setAnalyzing(false);
    }
  };

  // 料理名を編集してAIで再解析 (名前をヒントとして渡す)
  const onReanalyzeWithHint = async (hint: string) => {
    if (!hasApiKey) {
      Alert.alert('APIキーが未登録です', '設定タブからAPIキーを登録してください。');
      return;
    }
    setAnalyzing(true);
    try {
      const model = ((await getSetting('model')) as ClaudeModel | null) ?? 'gemini-2.5-flash-lite';
      const result = await analyzeMealPhoto(meal.photo_uri, model, hint);
      await updateMealAnalysis(meal.id, JSON.stringify(result));
      await recomputeDailySummary(toDateKey(meal.taken_at));
      const updated = await getMeal(meal.id);
      setMeal(updated);
      setEditNameVisible(false);
    } catch (e) {
      const msg = e instanceof ClaudeApiError ? e.message : '再解析に失敗しました';
      Alert.alert('エラー', msg);
    } finally {
      setAnalyzing(false);
    }
  };

  // 料理名のみ編集 (栄養値そのまま、AI呼ばない)
  const onSaveNameOnly = async (name: string) => {
    if (!analysis) return;
    const updatedAnalysis: MealAnalysis = { ...analysis, summary: name };
    await updateMealAnalysis(meal.id, JSON.stringify(updatedAnalysis));
    const updated = await getMeal(meal.id);
    setMeal(updated);
    setEditNameVisible(false);
  };

  const onDelete = () => {
    Alert.alert('この記録を削除', '元に戻せません。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          await deletePhotoFile(meal.photo_uri);
          await deleteMeal(meal.id);
          await recomputeDailySummary(toDateKey(meal.taken_at));
          router.back();
        },
      },
    ]);
  };

  const onDateSave = async (selected: Date) => {
    setDatePickerVisible(false);
    const newTs = selected.getTime();
    if (newTs === meal.taken_at) return;
    const oldDateKey = toDateKey(meal.taken_at);
    const newDateKey = toDateKey(newTs);
    await updateMealTakenAt(meal.id, newTs);
    // 同一日内の時刻変更ならrecompute1回で十分、日が跨いだ場合のみ両日recompute
    if (oldDateKey !== newDateKey) {
      await recomputeDailySummary(oldDateKey);
    }
    await recomputeDailySummary(newDateKey);
    const updated = await getMeal(meal.id);
    setMeal(updated);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#F8FAF9' }}>
      <Image source={{ uri: meal.photo_uri }} style={styles.photo} contentFit="cover" />

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>撮影日時</Text>
        <View style={styles.dateMainRow}>
          <View style={styles.dateTextWrap}>
            <Text style={styles.dateBigText}>
              {new Date(meal.taken_at).toLocaleDateString('ja-JP', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'short',
              })}
            </Text>
            <Text style={styles.dateTimeText}>
              {new Date(meal.taken_at).toLocaleTimeString('ja-JP', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
          <Pressable style={styles.dateEditBtn} onPress={() => setDatePickerVisible(true)}>
            <Ionicons name="pencil" size={14} color="#2A9D8F" />
            <Text style={styles.dateEditBtnText}>変更</Text>
          </Pressable>
        </View>
      </View>

      <DateEditModal
        visible={datePickerVisible}
        initialDate={new Date(meal.taken_at)}
        onCancel={() => setDatePickerVisible(false)}
        onSave={onDateSave}
      />

      {analysis && (
        <EditFoodNameModal
          visible={editNameVisible}
          initialName={analysis.summary}
          onCancel={() => setEditNameVisible(false)}
          onSaveNameOnly={onSaveNameOnly}
          onReanalyze={onReanalyzeWithHint}
          busy={analyzing}
        />
      )}

      {analysis ? (
        <View style={styles.section}>
          <Pressable
            style={styles.summaryRow}
            onPress={() => setEditNameVisible(true)}
            hitSlop={4}
          >
            <Text style={styles.summary}>{analysis.summary}</Text>
            <View style={styles.editNameBadge}>
              <Ionicons name="pencil" size={12} color="#2A9D8F" />
              <Text style={styles.editNameBadgeText}>修正</Text>
            </View>
          </Pressable>

          <View style={styles.macros}>
            <Macro label="カロリー" value={`約 ${Math.round(analysis.calories_kcal)} kcal`} />
            <Macro label="炭水化物" value={`約 ${analysis.carbs_g} g`} />
            <Macro label="たんぱく質" value={`約 ${analysis.protein_g} g`} />
            <Macro label="脂質" value={`約 ${analysis.fat_g} g`} />
          </View>

          {analysis.items.length > 0 && (
            <View style={styles.itemsSection}>
              <Text style={styles.itemsTitle}>含まれる料理</Text>
              {analysis.items.map((item, i) => (
                <Text key={i} style={styles.itemText}>
                  ・{item.name}
                  {item.estimated_grams ? `（約${item.estimated_grams}g）` : ''}
                </Text>
              ))}
            </View>
          )}

          {analysis.notes && (
            <View style={styles.notesBox}>
              <Ionicons name="information-circle" size={16} color="#2A9D8F" />
              <Text style={styles.notesText}>{analysis.notes}</Text>
            </View>
          )}

          <Pressable style={styles.reanalyzeBtn} onPress={onAnalyze} disabled={analyzing}>
            {analyzing ? (
              <ActivityIndicator color="#2A9D8F" />
            ) : (
              <Text style={styles.reanalyzeText}>再解析</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.unanalyzedText}>まだ解析されていません</Text>
          <Pressable style={styles.analyzeBtn} onPress={onAnalyze} disabled={analyzing}>
            {analyzing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="sparkles" size={18} color="#fff" />
                <Text style={styles.analyzeBtnText}>AIで栄養解析</Text>
              </>
            )}
          </Pressable>
          {!hasApiKey && (
            <Pressable
              style={styles.apiKeyHint}
              onPress={() => router.push('/(tabs)/settings')}
            >
              <Ionicons name="alert-circle" size={14} color="#E76F51" />
              <Text style={styles.apiKeyHintText}>
                先にAPIキー登録が必要です（タップで設定へ）
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.section}>
        <Pressable style={styles.deleteBtn} onPress={onDelete}>
          <Ionicons name="trash" size={18} color="#E76F51" />
          <Text style={styles.deleteBtnText}>この記録を削除</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function Macro({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.macroBox}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  notfoundText: { fontSize: 16, color: '#444', fontWeight: '600', marginTop: 12 },
  notfoundHint: { fontSize: 13, color: '#888', marginTop: 4 },
  notfoundBtn: {
    marginTop: 24,
    backgroundColor: '#2A9D8F',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  notfoundBtnText: { color: '#fff', fontWeight: '600' },
  photo: { width: '100%', aspectRatio: 1, backgroundColor: '#000' },
  section: { backgroundColor: '#fff', marginTop: 12, padding: 16 },
  sectionLabel: { fontSize: 11, color: '#888', marginBottom: 8, fontWeight: '600', letterSpacing: 0.3 },
  dateMainRow: { flexDirection: 'row', alignItems: 'center' },
  dateTextWrap: { flex: 1 },
  dateBigText: { fontSize: 18, color: '#222', fontWeight: '700' },
  dateTimeText: { fontSize: 14, color: '#666', marginTop: 2 },
  dateEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#E8F4F2',
    borderRadius: 18,
  },
  dateEditBtnText: { color: '#2A9D8F', fontWeight: '700', fontSize: 13, marginLeft: 4 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    minHeight: 44,
  },
  summary: { flex: 1, fontSize: 18, fontWeight: '700', color: '#222' },
  editNameBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F4F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginLeft: 8,
  },
  editNameBadgeText: { color: '#2A9D8F', fontSize: 12, fontWeight: '700', marginLeft: 4 },
  macros: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  macroBox: { width: '50%', padding: 4 },
  macroLabel: { fontSize: 12, color: '#888' },
  macroValue: { fontSize: 18, fontWeight: '600', color: '#222', marginTop: 2 },
  itemsSection: { marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  itemsTitle: { fontSize: 12, color: '#888', marginBottom: 6 },
  itemText: { fontSize: 14, color: '#333', lineHeight: 22 },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 12,
    padding: 10,
    backgroundColor: '#EFF7F5',
    borderRadius: 8,
  },
  notesText: { flex: 1, marginLeft: 6, color: '#666', fontSize: 13, lineHeight: 18 },
  reanalyzeBtn: {
    marginTop: 16,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A9D8F',
    borderRadius: 8,
  },
  reanalyzeText: { color: '#2A9D8F', fontWeight: '600' },
  unanalyzedText: { color: '#888', textAlign: 'center', marginBottom: 12 },
  analyzeBtn: {
    flexDirection: 'row',
    backgroundColor: '#2A9D8F',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzeBtnText: { color: '#fff', fontWeight: '600', marginLeft: 6, fontSize: 16 },
  apiKeyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    padding: 8,
    backgroundColor: '#FCE7E0',
    borderRadius: 6,
  },
  apiKeyHintText: { color: '#E76F51', marginLeft: 6, fontSize: 12 },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  deleteBtnText: { color: '#E76F51', marginLeft: 6, fontSize: 14 },
});
