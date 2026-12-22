import { Platform, View } from 'react-native';
import { useStore } from '@/store';
import { Chip, ChipWrap, T } from './kit';
import { ToggleRow } from './forms';
import { notice, toast } from './feedback';
import { enableNotifications } from './useNotificationSync';

/** Switch for phone reminders plus how many days ahead to warn. */
export function NotificationSettings() {
  const { s, a } = useStore();
  const on = s.settings.notifications;
  const onToggle = async (v: boolean) => {
    if (!v) {
      a.setSettings({ notifications: false });
      return;
    }
    if (Platform.OS === 'web') {
      notice('Reminders need the full phone app', 'Notifications are not available in the Home Screen web version. Everything due still shows on the Plan screen.');
      return;
    }
    const ok = await enableNotifications();
    if (ok) {
      a.setSettings({ notifications: true });
      toast('Reminders are on');
    } else {
      a.setSettings({ notifications: false });
      notice('Notifications are off', 'Allow notifications for this app in your phone’s Settings, then turn this on again.');
    }
  };
  return (
    <View>
      <ToggleRow icon="bell" title="Phone reminders" sub="A notification before each bill, EMI or card due date" value={on} onChange={onToggle} last={!on} />
      {on ? (
        <View style={{ paddingVertical: 10, gap: 8 }}>
          <T v="small">Warn me ahead by</T>
          <ChipWrap>
            {([1, 3, 7] as const).map((d) => (
              <Chip key={d} label={d === 1 ? '1 day' : `${d} days`} selected={s.settings.leadDays === d} onPress={() => a.setSettings({ leadDays: d })} />
            ))}
          </ChipWrap>
          <T v="tiny">You also get one on the due date itself, at 9 in the morning.</T>
        </View>
      ) : null}
    </View>
  );
}
