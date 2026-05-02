import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCameraAction } from './CameraActionContext';

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  history: 'grid',
  calendar: 'calendar',
  index: 'camera',
  chat: 'chatbubbles',
  settings: 'settings',
};

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { triggerShutter, busy } = useCameraAction();
  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <View style={styles.bar}>
        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          const { options } = descriptors[route.key];
          const label = (options.title ?? route.name) as string;
          const iconName = ICON_MAP[route.name] ?? 'ellipse';
          const isFab = route.name === 'index';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name as never);
            }
          };

          if (isFab) {
            // 撮影タブ上ならシャッター発動、それ以外なら撮影タブへ遷移
            const handlePress = () => {
              if (isFocused) {
                triggerShutter();
              } else {
                onPress();
              }
            };
            return (
              <View key={route.key} style={styles.fabSlot}>
                <Pressable
                  onPress={handlePress}
                  style={({ pressed }) => [
                    styles.fab,
                    isFocused && styles.fabActive,
                    pressed && styles.fabPressed,
                  ]}
                  hitSlop={8}
                  disabled={isFocused && busy}
                >
                  {isFocused && busy ? (
                    <ActivityIndicator color="#fff" />
                  ) : isFocused ? (
                    <View style={styles.shutterDisc} />
                  ) : (
                    <Ionicons name={iconName} size={28} color="#fff" />
                  )}
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable key={route.key} onPress={onPress} style={styles.tabItem}>
              <Ionicons
                name={iconName}
                size={22}
                color={isFocused ? '#2A9D8F' : '#999'}
              />
              <Text
                style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
                numberOfLines={1}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E0E0E0',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64, // iOS HIG: タブバー最小高さ ~ 49pt + 余白
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    minHeight: 44, // iOS HIG: 44pt最小タップ領域
  },
  tabLabel: { fontSize: 11, color: '#999', marginTop: 3, fontWeight: '500' },
  tabLabelActive: { color: '#2A9D8F', fontWeight: '700' },
  fabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2A9D8F',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -24, // タブバーから飛び出す
    shadowColor: '#1F756B',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabActive: {
    // 撮影タブ上のときも背景色は同じ。中身が白ディスクに変わるだけ
    shadowOpacity: 0.45,
  },
  fabPressed: {
    transform: [{ scale: 0.92 }],
    shadowOpacity: 0.2,
  },
  shutterDisc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
  },
});
