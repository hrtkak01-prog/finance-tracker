import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useStore } from '@/store';
import { Icon } from './Icon';
import { Btn, T } from './kit';
import { C } from './theme';

const RELOCK_AFTER_MS = 60_000;

/** Asks for Face ID, fingerprint or the phone passcode when the app opens, if app lock is on. */
export function AppLock({ children }: { children: ReactNode }) {
  const { s } = useStore();
  const enabled = s.settings.appLock && Platform.OS !== 'web';
  const [locked, setLocked] = useState(enabled);
  const [message, setMessage] = useState('');
  const left = useRef<number | null>(null);
  const busy = useRef(false);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) {
        // Nothing to check against (no screen lock on the phone), so do not trap the person out.
        setLocked(false);
        return;
      }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Finance Tracker', fallbackLabel: 'Use passcode' });
      if (r.success) {
        setLocked(false);
        setMessage('');
      } else {
        setMessage('Could not verify it is you. Try again.');
      }
    } catch {
      setMessage('Unlocking is not available right now. Try again.');
    } finally {
      busy.current = false;
    }
  }, []);

  // Ask whenever the app is locked: at start-up and after coming back from the background.
  useEffect(() => {
    if (!enabled || !locked) return;
    const t = setTimeout(unlock, 0);
    return () => clearTimeout(t);
  }, [enabled, locked, unlock]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') left.current = Date.now();
      if (st === 'active' && left.current && Date.now() - left.current > RELOCK_AFTER_MS) {
        left.current = null;
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [enabled]);

  if (enabled && locked) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: C.greenBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="lock" size={34} color={C.green} />
        </View>
        <T v="title">Locked</T>
        <T v="small" style={{ textAlign: 'center' }}>
          {message || 'Your money details stay private.'}
        </T>
        <Btn label="Unlock" icon="lock" onPress={unlock} />
      </View>
    );
  }
  return <>{children}</>;
}
