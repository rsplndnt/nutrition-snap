import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Application from 'expo-application';
import {
  getSetting,
  setSetting,
  getBodyProfile,
  setBodyProfile,
  setDailyTargets,
} from '../../lib/db';
import { getApiKey, setApiKey, clearApiKey } from '../../lib/secure';
import { calcDailyTargets } from '../../lib/nutrition';
import { UsageCard } from '../../components/UsageCard';
import {
  GOAL_LABELS,
  MODEL_LABELS,
  SEX_LABELS,
  ACTIVITY_LABELS,
  type Goal,
  type ClaudeModel,
  type Sex,
  type ActivityLevel,
  type BodyProfile,
  type DailyTargets,
} from '../../types';

const GOALS: Goal[] = ['maintain', 'lose_weight', 'gain_muscle', 'low_carb', 'low_fat', 'high_protein'];
const MODELS: ClaudeModel[] = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro'];
const SEXES: Sex[] = ['male', 'female'];
const ACTIVITY_LEVELS: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];

export default function SettingsScreen() {
  const [goal, setGoal] = useState<Goal>('maintain');
  const [model, setModel] = useState<ClaudeModel>('gemini-2.5-flash-lite');
  const [apiKey, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showKey, setShowKey] = useState(false);

  // Body profile
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [activity, setActivity] = useState<ActivityLevel>('light');

  useEffect(() => {
    (async () => {
      const g = (await getSetting('goal')) as Goal | null;
      const m = (await getSetting('model')) as ClaudeModel | null;
      const k = await getApiKey();
      const body = await getBodyProfile();
      if (g) setGoal(g);
      if (m) {
        setModel(m);
      } else {
        // 初回: デフォルト(最安) を即DBに保存してチェックマークが付く状態にする
        await setSetting('model', 'gemini-2.5-flash-lite');
      }
      setHasKey(!!k);
      if (body) {
        setHeight(String(body.height_cm));
        setWeight(String(body.weight_kg));
        setAge(String(body.age));
        setSex(body.sex);
        setActivity(body.activity_level);
      }
    })();
  }, []);

  // 入力中フィールドごとの検証エラー
  const validationErrors = useMemo(() => {
    const e: { height?: string; weight?: string; age?: string } = {};
    if (height !== '') {
      const h = parseFloat(height);
      if (!h || h < 50 || h > 250) e.height = '50〜250 cm の範囲で入力';
    }
    if (weight !== '') {
      const w = parseFloat(weight);
      if (!w || w < 20 || w > 300) e.weight = '20〜300 kg の範囲で入力';
    }
    if (age !== '') {
      const a = parseInt(age, 10);
      if (!a || a < 5 || a > 120) e.age = '5〜120 歳の範囲で入力';
    }
    return e;
  }, [height, weight, age]);

  const computedTargets: DailyTargets | null = useMemo(() => {
    const h = parseFloat(height);
    const w = parseFloat(weight);
    const a = parseInt(age, 10);
    if (
      !h ||
      !w ||
      !a ||
      Object.keys(validationErrors).length > 0
    ) {
      return null;
    }
    const profile: BodyProfile = {
      height_cm: h,
      weight_kg: w,
      age: a,
      sex,
      activity_level: activity,
    };
    return calcDailyTargets(profile, goal);
  }, [height, weight, age, sex, activity, goal, validationErrors]);

  // 計算結果が変わったら保存 (debounce: 500ms 入力が止まってから書き込む)
  useEffect(() => {
    if (!computedTargets) return;
    const h = parseFloat(height);
    const w = parseFloat(weight);
    const a = parseInt(age, 10);
    const timer = setTimeout(() => {
      setBodyProfile({
        height_cm: h,
        weight_kg: w,
        age: a,
        sex,
        activity_level: activity,
      });
      setDailyTargets(computedTargets);
    }, 500);
    return () => clearTimeout(timer);
  }, [computedTargets, height, weight, age, sex, activity]);

  const onGoalSelect = async (g: Goal) => {
    setGoal(g);
    await setSetting('goal', g);
  };

  const onModelSelect = async (m: ClaudeModel) => {
    setModel(m);
    await setSetting('model', m);
  };

  const onSaveKey = async () => {
    const trimmed = apiKey.trim();
    if (trimmed.length < 20) {
      Alert.alert('APIキーが短すぎます', 'Google AI Studioで取得したキーを貼り付けてください。');
      return;
    }
    await setApiKey(trimmed);
    setHasKey(true);
    setEditing(false);
    setKey('');
    Alert.alert('保存しました', 'APIキーをKeychainに保存しました。');
  };

  const onClearKey = () => {
    Alert.alert('APIキーを削除', '本当に削除しますか?', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          await clearApiKey();
          setHasKey(false);
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#F8FAF9' }}
      contentContainerStyle={{ paddingBottom: 100 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>身体情報</Text>
        <Text style={styles.sectionDesc}>
          目標カロリー・栄養を自動計算するために使います。後でいつでも変更できます。
        </Text>

        <View style={styles.formRow}>
          <Text style={styles.formLabel}>身長</Text>
          <TextInput
            style={[styles.numInput, validationErrors.height && styles.numInputError]}
            keyboardType="number-pad"
            value={height}
            onChangeText={setHeight}
            placeholder="170"
          />
          <Text style={styles.unit}>cm</Text>
        </View>
        {validationErrors.height && (
          <Text style={styles.fieldError}>{validationErrors.height}</Text>
        )}
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>体重</Text>
          <TextInput
            style={[styles.numInput, validationErrors.weight && styles.numInputError]}
            keyboardType="decimal-pad"
            value={weight}
            onChangeText={setWeight}
            placeholder="65"
          />
          <Text style={styles.unit}>kg</Text>
        </View>
        {validationErrors.weight && (
          <Text style={styles.fieldError}>{validationErrors.weight}</Text>
        )}
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>年齢</Text>
          <TextInput
            style={[styles.numInput, validationErrors.age && styles.numInputError]}
            keyboardType="number-pad"
            value={age}
            onChangeText={setAge}
            placeholder="35"
          />
          <Text style={styles.unit}>歳</Text>
        </View>
        {validationErrors.age && (
          <Text style={styles.fieldError}>{validationErrors.age}</Text>
        )}

        <Text style={[styles.formLabel, { marginTop: 12, marginBottom: 4 }]}>性別</Text>
        <View style={styles.chipRow}>
          {SEXES.map((s) => (
            <Pressable
              key={s}
              style={[styles.chip, sex === s && styles.chipActive]}
              onPress={() => setSex(s)}
            >
              <Text style={[styles.chipText, sex === s && styles.chipTextActive]}>
                {SEX_LABELS[s]}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.formLabel, { marginTop: 12, marginBottom: 4 }]}>活動レベル</Text>
        {ACTIVITY_LEVELS.map((a) => (
          <Pressable key={a} style={styles.row} onPress={() => setActivity(a)}>
            <Text style={[styles.rowLabel, { flex: 1, fontSize: 14 }]}>{ACTIVITY_LABELS[a]}</Text>
            {activity === a && <Ionicons name="checkmark" size={20} color="#2A9D8F" />}
          </Pressable>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>目的</Text>
        <Text style={styles.sectionDesc}>
          AIアドバイスの方針 + 目標カロリー・PFCバランスの算定に使われます。
        </Text>
        {GOALS.map((g) => (
          <Pressable key={g} style={styles.row} onPress={() => onGoalSelect(g)}>
            <Text style={styles.rowLabel}>{GOAL_LABELS[g]}</Text>
            {goal === g && <Ionicons name="checkmark" size={22} color="#2A9D8F" />}
          </Pressable>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>1日の目標（自動計算）</Text>
        {computedTargets ? (
          <View style={styles.targetCard}>
            <TargetRow label="カロリー" value={computedTargets.calories_kcal} unit="kcal" highlight />
            <TargetRow label="たんぱく質" value={computedTargets.protein_g} unit="g" />
            <TargetRow label="脂質" value={computedTargets.fat_g} unit="g" />
            <TargetRow label="炭水化物" value={computedTargets.carbs_g} unit="g" />
            <Text style={styles.targetHint}>
              ※ Mifflin-St Jeor式 + 目的別補正で算出した目安です
            </Text>
          </View>
        ) : (
          <Text style={styles.targetEmpty}>身体情報を入力すると自動で計算されます</Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>API使用量（推定コスト）</Text>
        <UsageCard />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>使用モデル</Text>
        {MODELS.map((m) => (
          <Pressable key={m} style={styles.row} onPress={() => onModelSelect(m)}>
            <Text style={styles.rowLabel}>{MODEL_LABELS[m]}</Text>
            {model === m && <Ionicons name="checkmark" size={22} color="#2A9D8F" />}
          </Pressable>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Google AI APIキー</Text>
        <Text style={styles.sectionDesc}>
          AI解析・チャットに必要です。Keychainに安全に保存されます。
        </Text>
        {hasKey && !editing ? (
          <View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>● ● ● ● ● ● ● ●（保存済み）</Text>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Pressable style={styles.btnSecondary} onPress={() => setEditing(true)}>
                <Text style={styles.btnSecondaryText}>変更</Text>
              </Pressable>
              <Pressable style={styles.btnDanger} onPress={onClearKey}>
                <Text style={styles.btnDangerText}>削除</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View>
            <View style={styles.inputWithIconRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="AIzaSy..."
                value={apiKey}
                onChangeText={setKey}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={!showKey}
              />
              <Pressable
                style={styles.iconBtn}
                onPress={() => setShowKey((s) => !s)}
                hitSlop={8}
              >
                <Ionicons
                  name={showKey ? 'eye-off' : 'eye'}
                  size={20}
                  color="#9AA8AE"
                />
              </Pressable>
              <Pressable
                style={styles.iconBtn}
                onPress={async () => {
                  const text = await Clipboard.getStringAsync();
                  if (text) setKey(text.trim());
                }}
                hitSlop={8}
              >
                <Ionicons name="clipboard-outline" size={18} color="#2A9D8F" />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Pressable style={styles.btnPrimary} onPress={onSaveKey}>
                <Text style={styles.btnPrimaryText}>保存</Text>
              </Pressable>
              {editing && (
                <Pressable
                  style={styles.btnSecondary}
                  onPress={() => {
                    setEditing(false);
                    setKey('');
                    setShowKey(false);
                  }}
                >
                  <Text style={styles.btnSecondaryText}>キャンセル</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        <Pressable
          style={styles.linkRow}
          onPress={() => Linking.openURL('https://aistudio.google.com/app/apikey')}
        >
          <Ionicons name="open-outline" size={16} color="#2A9D8F" />
          <Text style={styles.linkText}>Google AI Studioでキーを取得（無料枠あり）</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>このアプリについて</Text>

        <View style={styles.disclaimerBox}>
          <Ionicons name="medkit-outline" size={14} color="#6B7C85" />
          <Text style={styles.disclaimerText}>
            <Text style={{ fontWeight: '700' }}>免責事項{'\n'}</Text>
            本アプリのAI解析・アドバイスは概算/参考情報です。医療上の判断・診断・治療には
            使えません。アレルギー、持病、妊娠・授乳中、体調不良の場合は必ず医師・栄養士・
            薬剤師にご相談ください。
          </Text>
        </View>

        <View style={[styles.disclaimerBox, { marginTop: 8 }]}>
          <Ionicons name="lock-closed-outline" size={14} color="#6B7C85" />
          <Text style={styles.disclaimerText}>
            <Text style={{ fontWeight: '700' }}>データの取り扱い{'\n'}</Text>
            食事写真と記録はあなたのiPhone内のみに保存されます (クラウド送信なし)。
            APIキーはKeychainに保存されます。AI解析時のみ写真がGoogle AIに送信されます
            (Google側のポリシーに準拠)。
          </Text>
        </View>

        <Pressable
          style={styles.linkRow}
          onPress={() =>
            Linking.openURL('https://rsplndnt.github.io/nutrition-snap/privacy.html')
          }
        >
          <Ionicons name="document-text-outline" size={16} color="#2A9D8F" />
          <Text style={styles.linkText}>プライバシーポリシー</Text>
        </Pressable>
      </View>

      <View style={styles.footer}>
        <View style={styles.savedHint}>
          <Ionicons name="checkmark-circle" size={12} color="#52B788" />
          <Text style={styles.savedHintText}>変更は自動で保存されます</Text>
        </View>
        <Text style={styles.footerText}>
          {Application.applicationName ?? 'Nutrition Snap'} v
          {Application.nativeApplicationVersion ?? '1.0.0'}
          {Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ''}
        </Text>
      </View>
    </ScrollView>
  );
}

function TargetRow({
  label,
  value,
  unit,
  highlight,
}: {
  label: string;
  value: number;
  unit: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.targetRow}>
      <Text style={styles.targetLabel}>{label}</Text>
      <Text style={[styles.targetValue, highlight && styles.targetValueHighlight]}>
        {value.toLocaleString()} <Text style={styles.targetUnit}>{unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: '#fff',
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  sectionTitle: { fontSize: 12, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionDesc: { fontSize: 12, color: '#999', marginTop: 4, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  rowLabel: { fontSize: 16, color: '#222' },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#fafafa',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  inputWithIconRow: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { padding: 8, marginLeft: 4 },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  formLabel: { fontSize: 14, color: '#444', width: 70 },
  numInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
    color: '#222',
  },
  numInputError: { borderBottomColor: '#E76F51' },
  fieldError: {
    fontSize: 11,
    color: '#E76F51',
    marginLeft: 78,
    marginTop: -4,
    marginBottom: 4,
  },
  unit: { fontSize: 14, color: '#888', marginLeft: 8, width: 30 },
  chipRow: { flexDirection: 'row' },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ddd',
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#2A9D8F', borderColor: '#2A9D8F' },
  chipText: { color: '#444' },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  targetCard: { backgroundColor: '#EFF7F5', borderRadius: 8, padding: 12, marginTop: 4 },
  targetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 6,
  },
  targetLabel: { fontSize: 14, color: '#666' },
  targetValue: { fontSize: 16, fontWeight: '600', color: '#222' },
  targetValueHighlight: { fontSize: 22, color: '#2A9D8F' },
  targetUnit: { fontSize: 12, color: '#888', fontWeight: '400' },
  targetHint: { fontSize: 11, color: '#aaa', marginTop: 8, lineHeight: 16 },
  targetEmpty: { fontSize: 13, color: '#999', textAlign: 'center', paddingVertical: 16 },
  btnPrimary: {
    backgroundColor: '#2A9D8F',
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: 8,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnSecondary: {
    backgroundColor: '#eee',
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: 8,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondaryText: { color: '#333', fontSize: 15, fontWeight: '600' },
  btnDanger: {
    backgroundColor: '#FCE7E0',
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDangerText: { color: '#E76F51', fontWeight: '700', fontSize: 15 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
  linkText: { color: '#2A9D8F', marginLeft: 6, fontSize: 14 },
  footer: { padding: 24, alignItems: 'center' },
  footerText: { color: '#aaa', fontSize: 12, marginTop: 8 },
  savedHint: { flexDirection: 'row', alignItems: 'center' },
  savedHintText: { fontSize: 11, color: '#9AA8AE', marginLeft: 4 },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAF9',
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  disclaimerText: { flex: 1, marginLeft: 6, color: '#6B7C85', fontSize: 12, lineHeight: 18 },
});
