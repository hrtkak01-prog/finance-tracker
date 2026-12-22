import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, Share, TextInput } from 'react-native';
import { useStore } from '@/store';
import { Btn, Card, SectionHead, T } from '@/ui/kit';
import { FormScreen, closeForm } from '@/ui/forms';
import { confirmAction, success, toast } from '@/ui/feedback';
import { C, R } from '@/ui/theme';

export default function DataScreen() {
  const { s, a } = useStore();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const json = a.exportData();
  const kb = Math.max(1, Math.round(json.length / 1024));

  const share = async () => {
    try {
      if (Platform.OS === 'web') {
        // iPhone Safari can hand the text to Notes, Messages, Files and so on; elsewhere copy it.
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title: 'Finance Tracker backup', text: json });
          return;
        }
        await Clipboard.setStringAsync(json);
        toast('Backup copied. Paste it somewhere safe.');
      } else {
        await Share.share({ message: json, title: 'Finance Tracker backup' });
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return; // closed the share sheet
      toast('Could not share the backup');
    }
  };
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(json);
      toast('Backup copied to the clipboard');
    } catch {
      toast('Could not copy');
    }
  };
  const paste = async () => {
    try {
      setText(await Clipboard.getStringAsync());
      setError('');
    } catch {
      toast('Could not read the clipboard');
    }
  };
  const restore = () => {
    confirmAction('Replace everything with this backup?', 'All data now in the app is replaced. This cannot be undone.', () => {
      const r = a.importData(text);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      success();
      toast('Backup restored');
      closeForm();
    }, 'Replace');
  };

  return (
    <FormScreen title="Backup and restore">
      <Card style={{ gap: 6 }}>
        <T v="h2">Your data lives only on this phone</T>
        <T v="small">There is no account or server. If you lose or reset the phone, the data goes with it, so save a backup now and then.</T>
      </Card>

      <SectionHead title="Save a backup" />
      <Card style={{ gap: 12 }}>
        <T v="small">
          {s.txns.length} transactions, {s.accounts.length} accounts, {s.loans.length} loans · about {kb} KB of text. Keep it somewhere private: it holds all your numbers.
        </T>
        <Btn label={Platform.OS === 'web' && !(typeof navigator !== 'undefined' && navigator.share) ? 'Copy backup' : 'Share backup'} icon="share" onPress={share} />
        <Btn label="Copy to clipboard" kind="outline" onPress={copy} />
      </Card>

      <SectionHead title="Restore a backup" />
      <Card style={{ gap: 12 }}>
        <T v="small">Paste the backup text you saved earlier.</T>
        <TextInput
          accessibilityLabel="Backup text"
          value={text}
          onChangeText={(t) => {
            setText(t);
            setError('');
          }}
          multiline
          placeholder="Paste backup here"
          placeholderTextColor={C.faint}
          style={{ minHeight: 110, maxHeight: 180, borderRadius: R.md, borderWidth: 1, borderColor: error ? C.danger : C.line, backgroundColor: C.bg, padding: 12, fontSize: 16, color: C.ink, textAlignVertical: 'top' }}
        />
        {error ? <T v="small" color={C.danger}>{error}</T> : null}
        <Btn label="Paste from clipboard" kind="outline" onPress={paste} />
        <Btn label="Restore" kind="dark" disabled={!text.trim()} onPress={restore} />
      </Card>
    </FormScreen>
  );
}
