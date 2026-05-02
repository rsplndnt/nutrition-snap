import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { insertMeal, recomputeDailySummary } from '../../lib/db';
import { persistPhoto } from '../../lib/storage';
import { toDateKey } from '../../lib/nutrition';
import { importFromLibrary } from '../../lib/import';
import { getApiKey } from '../../lib/secure';
import { BatchAnalyzeModal } from '../../components/BatchAnalyzeModal';
import { StreakChip } from '../../components/StreakChip';
import { useCameraAction } from '../../components/CameraActionContext';

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [busy, setLocalBusy] = useState(false);
  const [flashCount, setFlashCount] = useState(0);
  const [active, setActive] = useState(true);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [batchVisible, setBatchVisible] = useState(false);
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { registerShutter, setBusy: setGlobalBusy } = useCameraAction();
  const flashAnim = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    useCallback(() => {
      setActive(true);
      getApiKey().then((k) => setHasApiKey(!!k));
      return () => setActive(false);
    }, []),
  );

  const playFlash = useCallback(() => {
    flashAnim.setValue(1);
    Animated.timing(flashAnim, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [flashAnim]);

  const onShutter = useCallback(async () => {
    if (busy || !cameraRef.current) return;
    setLocalBusy(true);
    setGlobalBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.6,
        skipProcessing: true,
      });
      if (!photo?.uri) throw new Error('no uri');
      playFlash();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const persistedUri = await persistPhoto(photo.uri);
      const now = Date.now();
      await insertMeal(persistedUri, now);
      await recomputeDailySummary(toDateKey(now));
      setFlashCount((c) => c + 1);
    } catch (e) {
      console.warn('shutter failed', e);
    } finally {
      setLocalBusy(false);
      setGlobalBusy(false);
    }
  }, [busy, playFlash, setGlobalBusy]);

  // タブバーのFABから呼べるように登録
  useEffect(() => {
    registerShutter(onShutter);
    return () => registerShutter(null);
  }, [registerShutter, onShutter]);

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera-outline" size={64} color="#666" />
        <Text style={styles.permissionTitle}>カメラへのアクセスが必要です</Text>
        <Text style={styles.permissionDesc}>食事の写真を撮影して記録します。</Text>
        <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission}>
          <Text style={styles.permissionBtnText}>カメラを許可</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const onPickFromLibrary = async () => {
    if (busy) return;
    setLocalBusy(true);
    setGlobalBusy(true);
    try {
      const { importedIds, errors, canceled } = await importFromLibrary();
      if (canceled) return;
      setFlashCount((c) => c + importedIds.length);

      if (importedIds.length > 0) {
        Alert.alert(
          `${importedIds.length}枚を取り込みました`,
          'AIで栄養解析しますか?\n（あとで履歴からも一括解析できます）',
          [
            { text: 'あとで', style: 'cancel' },
            {
              text: 'いま解析',
              onPress: () => {
                setBatchIds(importedIds);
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
      setLocalBusy(false);
      setGlobalBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      {active && (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          ratio="16:9"
        />
      )}

      {/* シャッターフラッシュ演出 */}
      <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flashAnim }]} />

      {/* 上部: ストリーク + 撮影状況/ヒント */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topInner}>
          <StreakChip variant="dark" style={{ marginBottom: 6, alignSelf: 'center' }} />
          {flashCount > 0 ? (
            <Pressable
              style={styles.counter}
              onPress={() => router.push('/(tabs)/history')}
            >
              <Ionicons name="checkmark-circle" size={16} color="#fff" />
              <Text style={styles.counterText}>{flashCount}枚記録 — 履歴を見る</Text>
              <Ionicons name="chevron-forward" size={14} color="#fff" />
            </Pressable>
          ) : (
            <View style={styles.hintChip}>
              <Ionicons name="restaurant" size={14} color="#fff" />
              <Text style={styles.hintText}>食事を撮影 → 下の◯ボタン</Text>
            </View>
          )}
          {hasApiKey === false && (
            <Pressable
              style={styles.apiKeyChip}
              onPress={() => router.push('/(tabs)/settings')}
            >
              <Ionicons name="key" size={12} color="#F4A261" />
              <Text style={styles.apiKeyChipText}>
                AI機能を使うにはAPIキー登録が必要 →
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* 取込ボタン (右上、手の届きやすさ重視で右下より上めに配置) */}
      <View style={[styles.importWrap, { top: insets.top + 60 }]} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onPickFromLibrary}
          disabled={busy}
        >
          <Ionicons name="images" size={20} color="#fff" />
          <Text style={styles.iconBtnLabel}>取込</Text>
        </TouchableOpacity>
      </View>

      <BatchAnalyzeModal
        visible={batchVisible}
        mealIds={batchIds}
        onClose={() => {
          setBatchVisible(false);
          setBatchIds([]);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#fff',
  },
  permissionTitle: { fontSize: 18, fontWeight: '600', marginTop: 16, color: '#222' },
  permissionDesc: { fontSize: 14, color: '#666', marginTop: 8, textAlign: 'center' },
  permissionBtn: {
    marginTop: 24,
    backgroundColor: '#2A9D8F',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
  },
  permissionBtnText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  flash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  topInner: { paddingHorizontal: 16, alignItems: 'center' },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,107,53,0.92)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  counterText: { color: '#fff', marginHorizontal: 6, fontSize: 13, fontWeight: '600' },
  hintChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  hintText: { color: '#fff', marginLeft: 6, fontSize: 12 },
  apiKeyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(244,162,97,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(244,162,97,0.5)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    marginTop: 8,
  },
  apiKeyChipText: { color: '#F4A261', marginLeft: 6, fontSize: 11, fontWeight: '600' },
  importWrap: {
    position: 'absolute',
    right: 16,
  },
  iconBtn: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 56,
  },
  iconBtnLabel: { color: '#fff', fontSize: 11, marginTop: 2, fontWeight: '600' },
});
