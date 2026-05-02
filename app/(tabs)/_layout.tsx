import { Tabs } from 'expo-router';
import { CustomTabBar } from '../../components/CustomTabBar';
import { CameraActionProvider } from '../../components/CameraActionContext';
import { OnboardingModal } from '../../components/OnboardingModal';

export default function TabsLayout() {
  return (
    <CameraActionProvider>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} />}
        initialRouteName="index"
        screenOptions={{
          headerStyle: { backgroundColor: '#fff' },
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Tabs.Screen name="history" options={{ title: '履歴' }} />
        <Tabs.Screen name="calendar" options={{ title: 'カレンダー' }} />
        <Tabs.Screen name="index" options={{ title: '撮影', headerShown: false }} />
        <Tabs.Screen
          name="chat"
          options={{
            title: '相談',
            // チャット入力中はタブバーを自動で隠して、画面を広く使う
            tabBarHideOnKeyboard: true,
          }}
        />
        <Tabs.Screen name="settings" options={{ title: '設定' }} />
      </Tabs>
      <OnboardingModal />
    </CameraActionProvider>
  );
}
