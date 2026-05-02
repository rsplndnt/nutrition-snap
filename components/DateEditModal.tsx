import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

type Props = {
  visible: boolean;
  initialDate: Date;
  onCancel: () => void;
  onSave: (newDate: Date) => void;
};

export function DateEditModal({ visible, initialDate, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(initialDate);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Pressable onPress={onCancel} style={styles.headerBtn}>
              <Text style={styles.cancelText}>キャンセル</Text>
            </Pressable>
            <Text style={styles.title}>撮影日時を変更</Text>
            <Pressable onPress={() => onSave(draft)} style={styles.headerBtn}>
              <Text style={styles.saveText}>保存</Text>
            </Pressable>
          </View>

          <View style={styles.previewBox}>
            <Ionicons name="calendar" size={18} color="#2A9D8F" />
            <Text style={styles.previewText}>
              {draft.toLocaleString('ja-JP', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>

          <View style={styles.pickerArea}>
            <DateTimePicker
              value={draft}
              mode="datetime"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_, d) => {
                if (d) setDraft(d);
              }}
              maximumDate={new Date()}
              locale="ja-JP"
              themeVariant="light"
            />
          </View>

          <View style={styles.hintBox}>
            <Ionicons name="information-circle-outline" size={14} color="#888" />
            <Text style={styles.hintText}>
              LINE等でダウンロードした写真は撮影日時が取得できないため、ここで手動修正できます。
            </Text>
          </View>
        </Pressable>
      </Pressable>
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
    paddingVertical: 8,
  },
  headerBtn: { padding: 8, minWidth: 70 },
  cancelText: { color: '#888', fontSize: 15 },
  saveText: { color: '#2A9D8F', fontSize: 15, fontWeight: '700', textAlign: 'right' },
  title: { fontSize: 16, fontWeight: '700', color: '#222' },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF7F5',
    paddingVertical: 14,
    borderRadius: 10,
    marginVertical: 12,
  },
  previewText: { marginLeft: 8, fontSize: 16, color: '#222', fontWeight: '600' },
  pickerArea: {
    alignItems: 'center',
    paddingVertical: Platform.OS === 'ios' ? 0 : 12,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  hintText: { flex: 1, marginLeft: 6, color: '#888', fontSize: 11, lineHeight: 16 },
});
