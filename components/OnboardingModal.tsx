import { useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getSetting, setSetting } from '../lib/db';
import { COLORS } from '../lib/colors';

const { width: SCREEN_W } = Dimensions.get('window');

const SLIDES = [
  {
    icon: 'camera' as const,
    color: '#2A9D8F',
    title: 'ワンタップで記録',
    body: 'ボトム中央の◯ボタンで食事をパシャリ。\n確認画面なし、すぐ次が撮れます。',
  },
  {
    icon: 'sparkles' as const,
    color: '#5E60CE',
    title: 'AIで栄養を解析',
    body: '撮った写真を選んで「AIで解析」。\nカロリーやPFCを自動で見える化します。',
  },
  {
    icon: 'chatbubbles' as const,
    color: '#3E92CC',
    title: '健康全般を相談',
    body: '食材・薬・運動など、なんでも質問。\n買い物中の判断にも便利です。',
  },
  {
    icon: 'flame' as const,
    color: '#F4A261',
    title: '続けるほど見えてくる',
    body: 'ストリーク・カレンダー・グラフで\n自分の食習慣がわかってきます。',
  },
];

export function OnboardingModal() {
  const [visible, setVisible] = useState(false);
  const [page, setPage] = useState(0);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      // デフォルトモデルが未設定なら最安モデルをデフォルトに
      const m = await getSetting('model');
      if (!m) await setSetting('model', 'gemini-2.5-flash-lite');
      const seen = await getSetting('seen_onboarding');
      if (!seen) setVisible(true);
    })();
  }, []);

  const finish = async () => {
    await setSetting('seen_onboarding', '1');
    setVisible(false);
  };

  const goToSettings = async () => {
    await finish();
    setTimeout(() => router.push('/(tabs)/settings'), 200);
  };

  const isLast = page === SLIDES.length - 1;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={finish}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Pressable style={styles.skipBtn} onPress={finish} hitSlop={8}>
            <Text style={styles.skipText}>スキップ</Text>
          </Pressable>

          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const p = Math.round(e.nativeEvent.contentOffset.x / (SCREEN_W - 64));
              setPage(p);
            }}
            style={{ width: SCREEN_W - 64 }}
          >
            {SLIDES.map((slide, i) => (
              <View key={i} style={[styles.slide, { width: SCREEN_W - 64 }]}>
                <View style={[styles.iconCircle, { backgroundColor: `${slide.color}1A` }]}>
                  <Ionicons name={slide.icon} size={48} color={slide.color} />
                </View>
                <Text style={styles.title}>{slide.title}</Text>
                <Text style={styles.body}>{slide.body}</Text>
              </View>
            ))}
          </ScrollView>

          {/* ページインジケータ */}
          <View style={styles.dots}>
            {SLIDES.map((_, i) => (
              <View
                key={i}
                style={[styles.dot, i === page && styles.dotActive]}
              />
            ))}
          </View>

          {/* CTA */}
          {isLast ? (
            <View>
              <Pressable style={styles.btnPrimary} onPress={goToSettings}>
                <Text style={styles.btnPrimaryText}>APIキーを設定する</Text>
              </Pressable>
              <Pressable style={styles.btnSecondary} onPress={finish}>
                <Text style={styles.btnSecondaryText}>あとで（撮影だけ試す）</Text>
              </Pressable>
              <Text style={styles.note}>
                AI解析・チャット機能を使うには{'\n'}Google AI APIキーの登録が必要です（無料枠あり）
              </Text>
            </View>
          ) : (
            <Text style={styles.swipeHint}>← スワイプで進む →</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 8,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  skipBtn: {
    position: 'absolute',
    top: 12,
    right: 16,
    zIndex: 10,
    padding: 8,
  },
  skipText: { color: COLORS.textSubtle, fontSize: 13, fontWeight: '600' },
  slide: {
    paddingHorizontal: 24,
    alignItems: 'center',
    paddingVertical: 24,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  body: {
    fontSize: 14,
    color: COLORS.textSubtle,
    textAlign: 'center',
    lineHeight: 22,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E0E0E0',
    marginHorizontal: 3,
  },
  dotActive: {
    width: 16,
    backgroundColor: COLORS.primary,
  },
  btnPrimary: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    marginHorizontal: 16,
    borderRadius: 24,
    alignItems: 'center',
    marginTop: 8,
  },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnSecondary: {
    paddingVertical: 12,
    marginHorizontal: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  btnSecondaryText: { color: COLORS.textSubtle, fontWeight: '600', fontSize: 13 },
  note: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 16,
  },
  swipeHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingTop: 8,
    paddingBottom: 16,
  },
});
