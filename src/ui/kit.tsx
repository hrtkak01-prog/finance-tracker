import { createContext, useContext, useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Icon } from './Icon';
import { C, R, S, type Tone } from './theme';

// ---------- text ----------

type Variant = 'hero' | 'title' | 'h2' | 'h3' | 'body' | 'small' | 'label' | 'tiny';

const TEXT: Record<Variant, TextStyle> = {
  hero: { fontSize: 34, fontWeight: '700', letterSpacing: -0.8, color: C.ink },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.4, color: C.ink },
  h2: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, color: C.ink },
  h3: { fontSize: 15, fontWeight: '600', color: C.ink },
  body: { fontSize: 15, fontWeight: '400', color: C.ink },
  small: { fontSize: 13, fontWeight: '400', color: C.muted },
  label: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.7, color: C.muted, textTransform: 'uppercase' },
  tiny: { fontSize: 11.5, fontWeight: '500', color: C.muted },
};

export function T({ v = 'body', color, style, num, children, ...rest }: TextProps & { v?: Variant; color?: string; num?: boolean }) {
  return (
    <Text {...rest} style={[TEXT[v], num && { fontVariant: ['tabular-nums'] }, color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

// ---------- layout ----------

const ScrollCtx = createContext<(y: number) => void>(() => {});
/** Scrolls the surrounding Screen so that content offset `y` is near the top. */
export const useScrollTo = () => useContext(ScrollCtx);

export function Screen({
  title,
  subtitle,
  right,
  children,
  fab,
  header,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  fab?: { icon?: string; label: string; onPress: () => void };
  header?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollTo = (y: number) => scroller.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollCtx.Provider value={scrollTo}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: S.lg, paddingBottom: fab ? 110 : 40, gap: S.lg }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="title" accessibilityRole="header">
                {title}
              </T>
              {subtitle ? <T v="small">{subtitle}</T> : null}
            </View>
            {right}
          </View>
        ) : null}
        {header}
        {children}
      </ScrollView>
      </ScrollCtx.Provider>
      {fab ? <Fab {...fab} /> : null}
    </View>
  );
}

export function Fab({ icon = 'plus', label, onPress }: { icon?: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}>
      <Icon name={icon} size={26} color={C.white} stroke={2.2} />
    </Pressable>
  );
}

export function Card({ children, style, onPress, pad = true, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; pad?: boolean; tint?: string }) {
  const base: StyleProp<ViewStyle> = [styles.card, pad && { padding: S.lg }, tint ? { backgroundColor: tint, borderColor: 'transparent' } : null, style];
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
      <T v="h2" accessibilityRole="header">
        {title}
      </T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <T v="h3" color={C.green}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function IconBadge({ name, tone, size = 40 }: { name: string; tone: Tone; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={tone.fg} />
    </View>
  );
}

export function ListRow({
  icon,
  tone,
  title,
  sub,
  right,
  rightSub,
  rightColor,
  onPress,
  last,
  badge,
}: {
  icon?: string;
  tone?: Tone;
  title: string;
  sub?: string;
  right?: string;
  rightSub?: string;
  rightColor?: string;
  onPress?: () => void;
  last?: boolean;
  badge?: ReactNode;
}) {
  const body = (
    <View style={[styles.row, !last && styles.rowLine]}>
      {icon && tone ? <IconBadge name={icon} tone={tone} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="h3" numberOfLines={1}>
          {title}
        </T>
        {sub ? (
          <T v="small" numberOfLines={2}>
            {sub}
          </T>
        ) : null}
        {badge}
      </View>
      {right ? (
        <View style={{ alignItems: 'flex-end', gap: 2, maxWidth: '45%' }}>
          <T v="h3" num color={rightColor} numberOfLines={1}>
            {right}
          </T>
          {rightSub ? (
            <T v="small" numberOfLines={1}>
              {rightSub}
            </T>
          ) : null}
        </View>
      ) : null}
      {onPress && !right ? <Icon name="chev" size={18} color={C.faint} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {body}
    </Pressable>
  );
}

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: tone.bg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: R.pill }}>
      <Text style={{ color: tone.fg, fontSize: 11.5, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: string; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: C.greenBg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={C.green} />
      </View>
      <T v="h2" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T v="small" style={{ textAlign: 'center', maxWidth: 300 }}>
        {body}
      </T>
      {action ? <Btn label={action} onPress={onAction} small /> : null}
    </Card>
  );
}

// ---------- controls ----------

export function Btn({
  label,
  onPress,
  kind = 'primary',
  icon,
  small,
  disabled,
  full,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'dark' | 'soft' | 'outline' | 'danger';
  icon?: string;
  small?: boolean;
  disabled?: boolean;
  full?: boolean;
}) {
  const palette = {
    primary: { bg: C.green, fg: C.white, border: C.green },
    dark: { bg: C.ink, fg: C.white, border: C.ink },
    soft: { bg: C.greenBg, fg: C.green, border: C.greenBg },
    outline: { bg: 'transparent', fg: C.ink, border: C.line },
    danger: { bg: C.dangerBg, fg: C.danger, border: C.dangerBg },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: small ? 40 : 52,
          paddingHorizontal: small ? 16 : 22,
          borderRadius: small ? 12 : R.md,
          backgroundColor: palette.bg,
          borderWidth: 1,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
        full && { alignSelf: 'stretch' },
      ]}>
      {icon ? <Icon name={icon} size={small ? 16 : 18} color={palette.fg} stroke={2} /> : null}
      <Text style={{ color: palette.fg, fontSize: small ? 14 : 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, tone, icon }: { label: string; selected?: boolean; onPress?: () => void; tone?: Tone; icon?: string }) {
  const bg = selected ? (tone ? tone.fg : C.ink) : C.white;
  const fg = selected ? C.white : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 38,
        paddingHorizontal: 14,
        borderRadius: R.pill,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: selected ? bg : C.line,
        opacity: pressed ? 0.8 : 1,
      })}>
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** Chips that wrap onto several lines. */
export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

/** A single scrolling row of chips, for filters. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }} style={{ marginHorizontal: -S.lg }} contentInset={{ left: S.lg }}>
      <View style={{ width: S.lg - 8 }} />
      {children}
    </ScrollView>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={styles.seg} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[styles.segItem, on && styles.segOn]}>
            <Text style={{ fontSize: 14, fontWeight: on ? '700' : '600', color: on ? C.ink : C.muted }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- charts ----------

export function ProgressBar({ pct, color = C.green, track = C.inkBg, height = 8 }: { pct: number; color?: string; track?: string; height?: number }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p) }}>
      <View style={{ width: `${p}%`, height: '100%', borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

export function StackedBar({ parts, height = 12 }: { parts: { value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: height, overflow: 'hidden', backgroundColor: C.inkBg, gap: 2 }}>
      {total > 0 ? parts.filter((p) => p.value > 0).map((p, i) => <View key={i} style={{ flex: p.value, backgroundColor: p.color }} />) : null}
    </View>
  );
}

export function Donut({ parts, size = 150, stroke = 22, children }: { parts: { value: number; color: string }[]; size?: number; stroke?: number; children?: ReactNode }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.inkBg} strokeWidth={stroke} fill="none" />
        {total > 0
          ? parts
              .filter((p) => p.value > 0)
              .map((p, i) => {
                const len = (p.value / total) * circ;
                const gap = parts.filter((x) => x.value > 0).length > 1 ? Math.min(3, len * 0.2) : 0;
                const el = (
                  <Circle
                    key={i}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={p.color}
                    strokeWidth={stroke}
                    fill="none"
                    strokeDasharray={`${Math.max(0, len - gap)} ${circ - Math.max(0, len - gap)}`}
                    strokeDashoffset={-acc}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                );
                acc += len;
                return el;
              })
          : null}
      </Svg>
      {children}
    </View>
  );
}

/** Half-circle style gauge as a plain bar with a marker, used for affordability. */
export function Gauge({ pct, marks }: { pct: number; marks: { at: number; label: string }[] }) {
  const w = useRef(0);
  const p = Math.max(0, Math.min(100, pct));
  const color = p <= 40 ? C.green : p <= 50 ? C.gold : C.clay;
  return (
    <View onLayout={(e) => (w.current = e.nativeEvent.layout.width)}>
      <View style={{ height: 12, borderRadius: 12, backgroundColor: C.inkBg, overflow: 'hidden' }}>
        <View style={{ width: `${p}%`, height: '100%', backgroundColor: color, borderRadius: 12 }} />
      </View>
      <View style={{ height: 22 }}>
        {marks.map((m) => (
          <View key={m.label} style={{ position: 'absolute', left: `${m.at}%`, top: 0, alignItems: 'center', width: 60, marginLeft: -30 }}>
            <View style={{ width: 2, height: 6, backgroundColor: C.faint }} />
            <T v="tiny">{m.label}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  seg: { flexDirection: 'row', backgroundColor: C.inkBg, borderRadius: 14, padding: 3 },
  segItem: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 11, paddingHorizontal: 4 },
  segOn: { backgroundColor: C.white, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
});
