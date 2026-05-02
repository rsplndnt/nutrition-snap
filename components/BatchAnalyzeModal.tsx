import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { batchAnalyzeMeals, type BatchProgress, type BatchResult } from '../lib/batchAnalyze';

type Props = {
  visible: boolean;
  mealIds: string[];
  onClose: () => void;
  onCompleted?: (result: BatchResult) => void;
};

export function BatchAnalyzeModal({ visible, mealIds, onClose, onCompleted }: Props) {
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [result, setResult] = useState<BatchResult | null>(null);

  useEffect(() => {
    if (!visible) {
      setProgress(null);
      setResult(null);
      return;
    }
    if (mealIds.length === 0) {
      onClose();
      return;
    }
    let cancelled = false;
    (async () => {
      const r = await batchAnalyzeMeals(mealIds, (p) => {
        if (!cancelled) setProgress(p);
      });
      if (!cancelled) {
        setResult(r);
        onCompleted?.(r);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, mealIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDone = !!result;
  const total = progress?.total ?? mealIds.length;
  const done = progress?.done ?? 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {!isDone ? (
            <>
              <ActivityIndicator size="large" color="#2A9D8F" />
              <Text style={styles.title}>AI解析中...</Text>
              <Text style={styles.progressText}>
                {done} / {total} 件
              </Text>
              <View style={styles.barBg}>
                <View style={[styles.barFill, { width: `${pct}%` }]} />
              </View>
              <Text style={styles.hint}>
                {progress
                  ? `成功 ${progress.succeeded} / 失敗 ${progress.failed}`
                  : ''}
              </Text>
              <Text style={styles.cautionText}>解析中はこの画面を閉じないでください</Text>
            </>
          ) : (
            <>
              <Ionicons
                name={result!.failed === 0 ? 'checkmark-circle' : 'alert-circle'}
                size={48}
                color={result!.failed === 0 ? '#52B788' : '#F4A261'}
              />
              <Text style={styles.title}>完了</Text>
              <Text style={styles.resultText}>
                成功: {result!.succeeded}件 / 失敗: {result!.failed}件
              </Text>
              {result!.errors.length > 0 && (
                <Text style={styles.errorText} numberOfLines={3}>
                  {result!.errors[0]}
                </Text>
              )}
              <Pressable style={styles.btn} onPress={onClose}>
                <Text style={styles.btnText}>閉じる</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  card: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  title: { fontSize: 18, fontWeight: '600', color: '#222', marginTop: 12 },
  progressText: { fontSize: 14, color: '#666', marginTop: 8 },
  barBg: {
    width: '100%',
    height: 6,
    backgroundColor: '#eee',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 12,
  },
  barFill: { height: 6, backgroundColor: '#2A9D8F', borderRadius: 3 },
  hint: { fontSize: 12, color: '#888', marginTop: 8 },
  cautionText: { fontSize: 11, color: '#aaa', marginTop: 12 },
  resultText: { fontSize: 14, color: '#444', marginTop: 8 },
  errorText: { fontSize: 12, color: '#E76F51', marginTop: 8, textAlign: 'center' },
  btn: {
    backgroundColor: '#2A9D8F',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
  },
  btnText: { color: '#fff', fontWeight: '600' },
});
