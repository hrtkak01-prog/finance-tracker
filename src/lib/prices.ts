import type { Currency } from './types';

/** CoinGecko ids for coins people commonly hold. Anything else has to be priced by hand. */
export const COINGECKO_IDS: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  USDT: 'tether',
  USDC: 'usd-coin',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  MATIC: 'matic-network',
  DOT: 'polkadot',
  LTC: 'litecoin',
  AVAX: 'avalanche-2',
  LINK: 'chainlink',
  TRX: 'tron',
  SHIB: 'shiba-inu',
};

/**
 * Fetch current prices for the given coin symbols in the chosen currency.
 * Returns only the ones the service answered for. Throws on network failure.
 */
export async function fetchCryptoPrices(symbols: string[], currency: Currency, signal?: AbortSignal): Promise<Record<string, number>> {
  const known = symbols.map((s) => s.toUpperCase()).filter((s) => COINGECKO_IDS[s]);
  if (!known.length) return {};
  const ids = [...new Set(known.map((s) => COINGECKO_IDS[s]))].join(',');
  const vs = currency.toLowerCase();
  const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=${vs}`, { signal, headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Price service answered ${res.status}`);
  const json = (await res.json()) as Record<string, Record<string, number>>;
  const out: Record<string, number> = {};
  for (const sym of known) {
    const v = json[COINGECKO_IDS[sym]]?.[vs];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[sym] = v;
  }
  return out;
}
