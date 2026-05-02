import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation, useRouter } from 'expo-router';
import Markdown from 'react-native-markdown-display';
import { sendChatMessage, ClaudeApiError, type ChatTurn } from '../../lib/claude';
import {
  insertChatMessage,
  listChatMessages,
  getSetting,
  clearChat,
} from '../../lib/db';
import { getApiKey } from '../../lib/secure';
import { persistPhoto } from '../../lib/storage';
import type { ChatMessage, Goal, ClaudeModel } from '../../types';

// 基礎栄養知識への入り口 (タップでinputに自動投入、編集してから送信)
const SUGGESTION_QUESTIONS = [
  // 量の目安
  'ご飯1杯のカロリーと炭水化物は?',
  '食パン1枚の栄養価は?',
  '卵1個の栄養価は?',
  'バナナ1本のカロリーは?',
  // 食材
  '鶏むね肉100gのたんぱく質は?',
  '高たんぱく低脂質な食材おすすめは?',
  // 比較・選び方
  'コンビニおにぎりの平均カロリーは?',
  'プロテインバー選びのポイントは?',
  // 健康
  '妊娠中に控える食品は?',
  '市販の風邪薬と飲み合わせ悪いものは?',
];

export default function ChatScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(true);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const prevMessageCount = useRef(0);

  // キーボード状態を購読 (閉じるボタン表示用)
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const router = useRouter();
  const navigation = useNavigation();

  const load = useCallback(async () => {
    const items = await listChatMessages();
    setMessages(items);
    const k = await getApiKey();
    setHasApiKey(!!k);
  }, []);

  const onClearChat = useCallback(() => {
    Alert.alert('チャット履歴をクリア', '元に戻せません。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: 'クリア',
        style: 'destructive',
        onPress: async () => {
          await clearChat();
          setMessages([]);
        },
      },
    ]);
  }, []);

  // ヘッダー右に「クリア」ボタンを追加 (タブバーと被らないように)
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        messages.length > 0 ? (
          <Pressable onPress={onClearChat} style={styles.headerClearBtn} hitSlop={12}>
            <Ionicons name="trash-outline" size={20} color="#9AA8AE" />
          </Pressable>
        ) : null,
    });
  }, [navigation, messages.length, onClearChat]);

  useEffect(() => {
    load();
  }, [load]);

  const onSend = async () => {
    if (sending) return;
    const text = input.trim();
    if (!text && !pendingPhoto) return;
    if (!hasApiKey) {
      Alert.alert(
        'APIキーが未登録です',
        '設定タブからGoogle AI APIキーを登録してください。',
        [
          { text: 'キャンセル', style: 'cancel' },
          { text: '設定へ', onPress: () => router.push('/(tabs)/settings') },
        ],
      );
      return;
    }

    setSending(true);
    try {
      const userMsg = await insertChatMessage('user', text, pendingPhoto);
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setPendingPhoto(null);

      const goal = ((await getSetting('goal')) as Goal | null) ?? null;
      const model = ((await getSetting('model')) as ClaudeModel | null) ?? 'gemini-2.5-flash-lite';

      const allMessages = [...messages, userMsg];
      const history: ChatTurn[] = allMessages.map((m) => ({
        role: m.role,
        text: m.content,
        photoUri: m.photo_uri,
      }));

      const reply = await sendChatMessage(history, goal, model);
      const assistantMsg = await insertChatMessage('assistant', reply, null);
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (e) {
      const errMsg = e instanceof ClaudeApiError ? e.message : '送信に失敗しました';
      const errBubble = await insertChatMessage('assistant', `⚠️ ${errMsg}`, null);
      setMessages((prev) => [...prev, errBubble]);
    } finally {
      setSending(false);
    }
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.6,
    });
    if (!result.canceled && result.assets[0]) {
      const persisted = await persistPhoto(result.assets[0].uri);
      setPendingPhoto(persisted);
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('カメラへのアクセスが必要です', 'iPhoneの設定 → Expo Go → カメラ を許可してください。');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.6,
    });
    if (!result.canceled && result.assets[0]) {
      const persisted = await persistPhoto(result.assets[0].uri);
      setPendingPhoto(persisted);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 12, flexGrow: 1 }}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="chatbubbles-outline" size={48} color="#bbb" />
            <Text style={styles.emptyText}>AIに気軽に相談</Text>
            <Text style={styles.emptyHint}>食事・栄養・薬・運動など健康全般</Text>

            <Text style={styles.suggestionTitle}>よくある質問 (タップして編集)</Text>
            <View style={styles.chipsWrap}>
              {SUGGESTION_QUESTIONS.map((q) => (
                <Pressable
                  key={q}
                  style={styles.chip}
                  onPress={() => setInput(q)}
                >
                  <Text style={styles.chipText}>{q}</Text>
                </Pressable>
              ))}
            </View>

            {!hasApiKey && (
              <Pressable
                style={styles.apiKeyWarn}
                onPress={() => router.push('/(tabs)/settings')}
              >
                <Ionicons name="alert-circle" size={16} color="#E76F51" />
                <Text style={styles.apiKeyWarnText}>
                  APIキー未登録 — 設定タブで登録してください
                </Text>
              </Pressable>
            )}
          </View>
        }
        onContentSizeChange={() => {
          // メッセージ数が増えたときだけスクロール (フォーカスや再描画では呼ばない)
          if (messages.length !== prevMessageCount.current) {
            prevMessageCount.current = messages.length;
            listRef.current?.scrollToEnd({ animated: true });
          }
        }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user' ? styles.userBubble : styles.assistantBubble,
            ]}
          >
            {item.photo_uri && (
              <Image source={{ uri: item.photo_uri }} style={styles.bubbleImage} contentFit="cover" />
            )}
            {item.content ? (
              item.role === 'assistant' ? (
                <Markdown style={markdownStyles}>{item.content}</Markdown>
              ) : (
                <Text style={styles.userText}>{item.content}</Text>
              )
            ) : null}
          </View>
        )}
      />

      {pendingPhoto && (
        <View style={styles.pendingPreview}>
          <Image source={{ uri: pendingPhoto }} style={styles.pendingThumb} contentFit="cover" />
          <Pressable onPress={() => setPendingPhoto(null)} style={styles.pendingRemove}>
            <Ionicons name="close-circle" size={24} color="#fff" />
          </Pressable>
        </View>
      )}

      {/* キーボード表示中のみ閉じるバーを出す */}
      {keyboardOpen && (
        <Pressable onPress={() => Keyboard.dismiss()} style={styles.dismissBar}>
          <Ionicons name="chevron-down" size={16} color="#6B7C85" />
          <Text style={styles.dismissBarText}>キーボードを閉じる</Text>
        </Pressable>
      )}

      <View style={styles.inputBar}>
        <Pressable onPress={takePhoto} style={styles.iconBtn} hitSlop={6}>
          <Ionicons name="camera" size={22} color="#2A9D8F" />
        </Pressable>
        <Pressable onPress={pickPhoto} style={styles.iconBtn} hitSlop={6}>
          <Ionicons name="image" size={22} color="#2A9D8F" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <TextInput
            style={styles.input}
            placeholder="質問を入力..."
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={500}
          />
          {input.length >= 400 && (
            <Text
              style={[
                styles.counter,
                input.length >= 500 && styles.counterMax,
              ]}
            >
              {input.length} / 500
            </Text>
          )}
        </View>
        <Pressable onPress={onSend} disabled={sending} style={styles.iconBtn}>
          {sending ? (
            <ActivityIndicator color="#2A9D8F" />
          ) : (
            <Ionicons name="send" size={22} color="#2A9D8F" />
          )}
        </Pressable>
      </View>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 64, paddingHorizontal: 24 },
  emptyText: { fontSize: 18, color: '#264653', fontWeight: '700', marginTop: 12 },
  emptyHint: { fontSize: 13, color: '#6B7C85', marginTop: 6, textAlign: 'center', lineHeight: 20 },
  suggestionTitle: {
    fontSize: 12,
    color: '#6B7C85',
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 4,
  },
  chip: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#B8E0DA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
  },
  chipText: { color: '#2A9D8F', fontSize: 12, fontWeight: '600' },
  apiKeyWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FCE7E0',
    borderRadius: 8,
  },
  apiKeyWarnText: { color: '#E76F51', marginLeft: 6, fontSize: 13, fontWeight: '600' },
  bubble: {
    maxWidth: '85%',
    marginVertical: 4,
    padding: 10,
    borderRadius: 14,
  },
  userBubble: { backgroundColor: '#2A9D8F', alignSelf: 'flex-end' },
  assistantBubble: { backgroundColor: '#eee', alignSelf: 'flex-start' },
  userText: { color: '#fff', fontSize: 15 },
  assistantText: { color: '#222', fontSize: 15 },
  bubbleImage: { width: 200, height: 150, borderRadius: 8, marginBottom: 6 },
  pendingPreview: {
    position: 'relative',
    margin: 8,
    width: 80,
    height: 80,
  },
  pendingThumb: { width: 80, height: 80, borderRadius: 8 },
  pendingRemove: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#000',
    borderRadius: 12,
  },
  dismissBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    backgroundColor: '#EFF2F1',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#E4E9E7',
  },
  dismissBarText: { color: '#6B7C85', fontSize: 12, marginLeft: 4 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    maxHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f4f4f4',
    borderRadius: 18,
    fontSize: 15,
  },
  counter: {
    position: 'absolute',
    right: 8,
    bottom: -14,
    fontSize: 10,
    color: '#9AA8AE',
  },
  counterMax: { color: '#E76F51', fontWeight: '700' },
  headerClearBtn: { paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
});

// react-native-markdown-display 用のスタイル (バブル内に表示)
const markdownStyles = StyleSheet.create({
  body: { color: '#222', fontSize: 15, lineHeight: 22 },
  paragraph: { marginTop: 0, marginBottom: 6 },
  heading1: { fontSize: 18, fontWeight: '700', marginTop: 4, marginBottom: 6, color: '#264653' },
  heading2: { fontSize: 16, fontWeight: '700', marginTop: 4, marginBottom: 6, color: '#264653' },
  heading3: { fontSize: 15, fontWeight: '700', marginTop: 4, marginBottom: 4, color: '#264653' },
  strong: { fontWeight: '700' },
  em: { fontStyle: 'italic' },
  bullet_list: { marginVertical: 4 },
  ordered_list: { marginVertical: 4 },
  list_item: { marginBottom: 2 },
  code_inline: {
    backgroundColor: '#EFF2F1',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    fontSize: 13,
  },
  fence: {
    backgroundColor: '#EFF2F1',
    padding: 8,
    borderRadius: 6,
    fontSize: 13,
  },
  blockquote: {
    backgroundColor: '#F8FAF9',
    borderLeftWidth: 3,
    borderLeftColor: '#2A9D8F',
    paddingLeft: 8,
    paddingVertical: 4,
  },
  hr: { backgroundColor: '#E4E9E7', height: 1, marginVertical: 6 },
  link: { color: '#2A9D8F', textDecorationLine: 'underline' },
});
