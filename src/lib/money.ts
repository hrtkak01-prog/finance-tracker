import type { Currency } from './types';

export const CURRENCIES: Record<Currency, { sym: string; name: string; indian: boolean }> = {
  INR: { sym: '₹', name: 'Indian rupee', indian: true },
  USD: { sym: '$', name: 'US dollar', indian: false },
  EUR: { sym: '€', name: 'Euro', indian: false },
  GBP: { sym: '£', name: 'Pound sterling', indian: false },
};

/** Group digits. Indian style is 12,34,567; everything else is 1,234,567. */
export function groupDigits(intStr: string, indian: boolean): string {
  if (!indian || intStr.length <= 3) return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const last3 = intStr.slice(-3);
  const rest = intStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return rest + ',' + last3;
}

export type FmtOpts = { sign?: boolean; decimals?: number };

/** Format an amount, e.g. ₹1,23,456. Shows paise only for small non-whole amounts. */
export function fmt(n: number, cur: Currency = 'INR', opts: FmtOpts = {}): string {
  const { sym, indian } = CURRENCIES[cur];
  if (!Number.isFinite(n)) return sym + '0';
  const abs = Math.abs(n);
  const decimals = opts.decimals ?? (abs < 1000 && Math.abs(abs - Math.round(abs)) > 0.004 ? 2 : 0);
  const fixed = abs.toFixed(decimals);
  const [i, d] = fixed.split('.');
  const body = groupDigits(i, indian) + (d ? '.' + d : '');
  const negative = n < 0 && Number(fixed) !== 0;
  const prefix = negative ? '−' : opts.sign && Number(fixed) !== 0 ? '+' : '';
  return prefix + sym + body;
}

/** Compact form: ₹4.09 L, ₹1.20 Cr, $4.1M. */
export function fmtShort(n: number, cur: Currency = 'INR'): string {
  const { sym, indian } = CURRENCIES[cur];
  const abs = Math.abs(n);
  const sg = n < 0 ? '−' : '';
  if (indian) {
    if (abs >= 1e7) return `${sg}${sym}${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sg}${sym}${(abs / 1e5).toFixed(2)} L`;
    return fmt(n, cur);
  }
  if (abs >= 1e6) return `${sg}${sym}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e5) return `${sg}${sym}${(abs / 1e3).toFixed(0)}K`;
  return fmt(n, cur);
}

/** Parse what a person types into an amount field. Accepts commas and symbols. */
export function parseAmount(text: string): number {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  const norm = firstDot < 0 ? cleaned : cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  const n = parseFloat(norm);
  return Number.isFinite(n) ? n : 0;
}

/** Quantity formatting for shares and coins. */
export function fmtQty(q: number): string {
  const a = Math.abs(q);
  const d = a >= 1000 ? 0 : a >= 100 ? 2 : a >= 1 ? 3 : 6;
  const s = q.toFixed(d);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

export const pct = (n: number, digits = 0) => `${n.toFixed(digits)}%`;
