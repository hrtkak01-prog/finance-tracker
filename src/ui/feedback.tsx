import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { C, R } from './theme';
import { T } from './kit';

/** A light tap on devices that have a haptic engine. Never throws. */
export function tap() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function success() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Ask before doing something that cannot be undone. Works on phones and in a browser. */
export function confirmAction(title: string, message: string, onYes: () => void, yesLabel = 'Delete') {
  if (Platform.OS === 'web') {
    const ok = typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(`${title}\n\n${message}`) : true;
    if (ok) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yesLabel, style: 'destructive', onPress: onYes },
  ]);
}

export function notice(title: string, message: string) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

type Listener = (m: string | null) => void;
const listeners = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Show a short message at the bottom of the screen. */
export function toast(message: string) {
  listeners.forEach((l) => l(message));
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((l) => l(null)), 2600);
}

export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    listeners.add(setMsg);
    return () => {
      listeners.delete(setMsg);
    };
  }, []);
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <T v="body" color={C.white} style={{ fontWeight: '600' }}>
          {msg}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 96, alignItems: 'center', paddingHorizontal: 20 },
  toast: { backgroundColor: C.ink, borderRadius: R.pill, paddingHorizontal: 18, paddingVertical: 12, maxWidth: 420 },
});
