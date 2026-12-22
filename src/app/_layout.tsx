import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/store';
import { AppLock } from '@/ui/AppLock';
import { ToastHost } from '@/ui/feedback';
import { C } from '@/ui/theme';
import { useNotificationSync } from '@/ui/useNotificationSync';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.bg, card: C.white, text: C.ink, border: C.line, primary: C.green } };

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Gate />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Gate() {
  const { ready, s } = useStore();
  useNotificationSync();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator color={C.green} />
      </View>
    );
  }

  const modal = { presentation: 'modal' as const, headerShown: false };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="dark" />
      <AppLock>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Protected guard={!s.onboarded}>
            <Stack.Screen name="welcome" />
          </Stack.Protected>
          <Stack.Protected guard={s.onboarded}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="customise" />
            <Stack.Screen name="txn" options={modal} />
            <Stack.Screen name="account" options={modal} />
            <Stack.Screen name="loan" options={modal} />
            <Stack.Screen name="reminder" options={modal} />
            <Stack.Screen name="goal" options={modal} />
            <Stack.Screen name="scheme" options={modal} />
            <Stack.Screen name="borrow" options={modal} />
            <Stack.Screen name="trade" options={modal} />
            <Stack.Screen name="price" options={modal} />
            <Stack.Screen name="budget" options={modal} />
            <Stack.Screen name="salary" options={modal} />
            <Stack.Screen name="category" options={modal} />
            <Stack.Screen name="data" options={modal} />
          </Stack.Protected>
        </Stack>
      </AppLock>
      <ToastHost />
    </ThemeProvider>
  );
}
