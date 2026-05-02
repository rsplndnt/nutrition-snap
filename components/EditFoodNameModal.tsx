import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../lib/colors';

type Props = {
  visible: boolean;
  initialName: string;
  /** 名前のみ保存 (栄養値はそのまま) */
  onSaveNameOnly: (name: string) => void | Promise<void>;
  /** 名前をヒントにAI再解析 */
  onReanalyze: (name: string) => void | Promise<void>;
  onCancel: () => void;
  /** 再解析中かどうか */
  busy?: boolean;
};

export function EditFoodNameModal({
  visible,
  initialName,
  onSaveNameOnly,
  onReanalyze,
  onCancel,
  busy = false,
}: Props) {
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (visible) setName(initialName);
  }, [visible, initialName]);

  const trimmed = name.trim();
  const changed = trimmed !== initialName.trim();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <Pressable onPress={onCancel} disabled={busy} style={styles.headerBtn}>
              <Text style={[styles.cancelText, busy && { opacity: 0.4 }]}>キャンセル</Text>
            </Pressable>
            <Text style={styles.title}>料理名を修正</Text>
            <View style={styles.headerBtn} />
          </View>

          <Text style={styles.label}>料理名</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            autoFocus
            editable={!busy}
            placeholder="例: 焼き鳥定食"
            maxLength={50}
            returnKeyType="done"
          />

          <View style={styles.actions}>
            <Pressable
              style={[
                styles.btnSecondary,
                (!trimmed || busy) && styles.btnDisabled,
              ]}
              onPress={() => onSaveNameOnly(trimmed)}
              disabled={!trimmed || busy}
            >
              <Ionicons name="save-outline" size={16} color={COLORS.text} />
              <Text style={styles.btnSecondaryText}>名前のみ保存</Text>
            </Pressable>
            <Pressable
              style={[styles.btnPrimary, (!trimmed || busy) && styles.btnDisabled]}
              onPress={() => onReanalyze(trimmed)}
              disabled={!trimmed || busy}
            >
              {busy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="sparkles" size={16} color="#fff" />
                  <Text style={styles.btnPrimaryText}>AIで再解析</Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.hintBox}>
            <Ionicons name="information-circle-outline" size={14} color={COLORS.textSubtle} />
            <Text style={styles.hintText}>
              「再解析」は料理名をヒントにAIが栄養値も計算しなおします。
              {'\n'}「名前のみ保存」は栄養値そのままで表示名だけ変えます。
            </Text>
          </View>
        </Pressable>
      </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
    paddingHorizontal: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    backgroundColor: '#ddd',
    borderRadius: 2,
    marginTop: 8,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  headerBtn: { padding: 8, minWidth: 80, minHeight: 44, justifyContent: 'center' },
  cancelText: { color: COLORS.textSubtle, fontSize: 15 },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  label: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fafafa',
    color: COLORS.text,
    minHeight: 48,
  },
  actions: { flexDirection: 'row', marginTop: 16, gap: 8 },
  btnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2F1',
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
    gap: 6,
  },
  btnSecondaryText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  btnPrimary: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
    gap: 6,
  },
  btnPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  btnDisabled: { opacity: 0.4 },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingTop: 12,
  },
  hintText: { flex: 1, marginLeft: 6, color: COLORS.textSubtle, fontSize: 11, lineHeight: 16 },
});
