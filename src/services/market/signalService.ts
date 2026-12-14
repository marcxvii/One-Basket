import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { MarketSignalQuote, MarketSignals } from '../../types/market';

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function roundRate(n: number): number {
  return Number(n.toFixed(6));
}

/**
 * Parse Sina Futures line:
 * var hq_str_hf_ES="7116.750,,7115.250,...,17:14:53,7068.750,7099.000,...,2026-12-14,..."
 * Index 0 = latest price, Index 7 = previous settlement/close, Index 6 = time, Index 12 = date
 */
export function parseSinaFuturesQuote(
  rawText: string,
  varName: 'hf_ES' | 'hf_NQ',
  symbol: string,
  name: string
): MarketSignalQuote | null {
  const re = new RegExp(`var\\s+hq_str_${varName}\\s*=\\s*"([^"]+)"`);
  const match = rawText.match(re);
  if (!match) return null;
  const parts = match[1].split(',');
  const value = Number(parts[0]);
  const prevClose = Number(parts[7]) || Number(parts[8]) || value;
  if (!Number.isFinite(value) || value <= 0) return null;

  const datePart = parts[12] || new Date().toISOString().slice(0, 10);
  const timePart = parts[6] || '';
  return {
    symbol,
    name,
    value: round2(value),
    prevClose: round2(prevClose),
    changePercent: prevClose > 0 ? roundRate((value - prevClose) / prevClose) : 0,
    updatedAt: timePart ? `${datePart} ${timePart}` : datePart,
  };
}

/**
 * Parse Tencent VIX line: v_us_VIX="...~name~...~price~prevClose~..."
 */
export function parseTencentVixQuote(rawText: string): MarketSignalQuote | null {
  const parts = rawText.split('~');
  if (parts.length < 10) return null;
  const value = Number(parts[3]);
  const prevClose = Number(parts[4]) || value;
  if (!Number.isFinite(value) || value <= 0) return null;
  return {
    symbol: 'VIX',
    name: 'VIX 恐慌指数',
    value: round2(value),
    prevClose: round2(prevClose),
    changePercent: prevClose > 0 ? roundRate((value - prevClose) / prevClose) : 0,
    updatedAt: parts[30] || new Date().toISOString().slice(0, 10),
  };
}

/**
 * Fetch live VIX & US Index Futures (ES / NQ) on Android native via CapacitorHttp.
 * On Web/PWA, gracefully returns null (falls back to prices.json marketSignals).
 */
export async function fetchLiveMarketSignals(): Promise<MarketSignals | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  const signals: MarketSignals = {};

  try {
    const res = await CapacitorHttp.get({
      url: 'https://hq.sinajs.cn/list=hf_ES,hf_NQ',
      headers: {
        Referer: 'https://finance.sina.com.cn/',
      },
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    const text = typeof res.data === 'string' ? res.data : '';
    const es = parseSinaFuturesQuote(text, 'hf_ES', 'ES', '标普期指');
    const nq = parseSinaFuturesQuote(text, 'hf_NQ', 'NQ', '纳指期指');
    if (es) signals.esFutures = es;
    if (nq) signals.nqFutures = nq;
  } catch {
    // Ignore transient failure
  }

  try {
    const res = await CapacitorHttp.get({
      url: 'https://qt.gtimg.cn/q=us.VIX',
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    const text = typeof res.data === 'string' ? res.data : '';
    const vix = parseTencentVixQuote(text);
    if (vix) signals.vix = vix;
  } catch {
    // Ignore transient failure
  }

  return Object.keys(signals).length > 0 ? signals : null;
}
