import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '@/store';
import { Icon } from '@/ui/Icon';
import { C } from '@/ui/theme';

export default function TabsLayout() {
  const { s } = useStore();
  const insets = useSafeAreaInsets();
  const m = s.settings.modules;
  const showWealth = m.goals || m.stocks || m.crypto || m.schemes;
  const bottom = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600', lineHeight: 16, paddingBottom: 2 },
        tabBarStyle: { backgroundColor: C.white, borderTopColor: C.line, height: 72 + bottom, paddingBottom: bottom + 10, paddingTop: 8 },
        sceneStyle: { backgroundColor: C.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <Icon name="home" color={color} size={22} /> }} />
      <Tabs.Screen name="ledger" options={{ title: 'Ledger', tabBarIcon: ({ color }) => <Icon name="list" color={color} size={22} /> }} />
      <Tabs.Screen name="credit" options={{ title: 'Credit', tabBarIcon: ({ color }) => <Icon name="card" color={color} size={22} /> }} />
      <Tabs.Screen name="wealth" options={{ title: 'Wealth', href: showWealth ? undefined : null, tabBarIcon: ({ color }) => <Icon name="trend" color={color} size={22} /> }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: ({ color }) => <Icon name="pie" color={color} size={22} /> }} />
    </Tabs>
  );
}
