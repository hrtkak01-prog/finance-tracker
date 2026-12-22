import type { Category } from '@/lib/types';

export const C = {
  bg: '#F4F2EC',
  card: '#FFFFFF',
  ink: '#15201B',
  muted: '#5A655F',
  faint: '#8B948F',
  line: '#E4E0D4',
  fill: '#F4F2EC',
  green: '#0B5D4B',
  greenBg: '#DCEFE7',
  clay: '#B4491A',
  clayDark: '#A8410F',
  clayBg: '#FBE6DA',
  blue: '#2753A3',
  blueBg: '#DEE7F7',
  purple: '#6A44A8',
  purpleBg: '#EAE2F6',
  gold: '#7A5200',
  goldBg: '#F7EBC9',
  inkBg: '#E8E5DB',
  white: '#FFFFFF',
  danger: '#B3261E',
  dangerBg: '#FBE3E0',
};

export type Tone = { fg: string; bg: string };

/** Index 0..5 used by categories and goals. */
export const TONES: Tone[] = [
  { fg: C.green, bg: C.greenBg },
  { fg: C.clayDark, bg: C.clayBg },
  { fg: C.blue, bg: C.blueBg },
  { fg: C.gold, bg: C.goldBg },
  { fg: C.purple, bg: C.purpleBg },
  { fg: C.ink, bg: C.inkBg },
];

export const tone = (i: number): Tone => TONES[((i % TONES.length) + TONES.length) % TONES.length];
export const catTone = (c: Pick<Category, 'color'> | undefined): Tone => tone(c?.color ?? 5);

export const R = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

/** Colours for charts and allocation, in order. */
export const CHART = ['#2753A3', '#0B5D4B', '#6A44A8', '#B4491A', '#8A5A00', '#15201B', '#5A8F7B', '#C98A3D'];
