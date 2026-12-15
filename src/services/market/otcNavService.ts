import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { BenchmarkId, OtcFundNavQuote } from '../../types/market';

const SIX_DIGIT_CODE_RE = /^\d{6}$/;

/**
 * Normalize a raw 6-digit Chinese OTC fund code.
 */
export function normalizeOtcCode(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return SIX_DIGIT_CODE_RE.test(trimmed) ? trimmed : null;
}

function roundNav(n: number): number {
  return Number(n.toFixed(4));
}

function roundRate(n: number): number {
  return Number(n.toFixed(6));
}

/**
 * Parse Eastmoney pingzhongdata JS payload into official confirmed NAV (never intraday estimate).
 */
export function parsePingzhongDataScript(
  code: string,
  scriptText: string,
  fallbackBenchmarkId: BenchmarkId = 'SPX'
): OtcFundNavQuote | null {
  const nameMatch = scriptText.match(/var\s+fS_name\s*=\s*"([^"]+)"/);
  const trendMatch = scriptText.match(/var\s+Data_netWorthTrend\s*=\s*(\[[\s\S]*?\]);/);
  if (!trendMatch) return null;

  try {
    const trend = JSON.parse(trendMatch[1]) as Array<{
      x?: number;
      y?: number;
      equityReturn?: number;
    }>;
    if (!Array.isArray(trend) || trend.length === 0) return null;

    const latest = trend[trend.length - 1];
    const prev = trend.length >= 2 ? trend[trend.length - 2] : latest;
    const nav = Number(latest?.y);
    const prevNav = Number(prev?.y) || nav;
    if (!Number.isFinite(nav) || nav <= 0) return null;

    const ts = Number(latest?.x);
    const navDate = Number.isFinite(ts)
      ? new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const rawEquityReturn = Number(latest?.equityReturn);
    const changePercent = Number.isFinite(rawEquityReturn)
      ? roundRate(rawEquityReturn / 100)
      : prevNav > 0
        ? roundRate((nav - prevNav) / prevNav)
        : 0;

    return {
      code,
      name: nameMatch?.[1]?.trim() || `基金 ${code}`,
      benchmarkId: fallbackBenchmarkId,
      nav: roundNav(nav),
      prevNav: roundNav(prevNav),
      changePercent,
      navDate,
      isLive: true,
    };
  } catch {
    return null;
  }
}

/**
 * Native Android/iOS HTTP fetch via CapacitorHttp (bypasses browser CORS completely).
 */
async function fetchOtcNavNative(
  code: string,
  fallbackBenchmarkId: BenchmarkId,
  fallbackName?: string
): Promise<OtcFundNavQuote | null> {
  // Primary: Eastmoney official historical NAV JSON API
  try {
    const res = await CapacitorHttp.get({
      url: `https://api.fund.eastmoney.com/f10/lsjz?fundCode=${encodeURIComponent(
        code
      )}&pageIndex=1&pageSize=2`,
      headers: {
        Referer: 'https://fundf10.eastmoney.com/',
        Accept: 'application/json',
      },
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    const payload =
      typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    const list = payload?.Data?.LSJZList;
    if (Array.isArray(list) && list.length > 0) {
      const latest = list[0];
      const prev = list[1];
      const nav = Number(latest?.DWJZ);
      const prevNav = Number(prev?.DWJZ) || nav;
      const navDate = String(latest?.FSRQ ?? '').slice(0, 10);
      if (
        Number.isFinite(nav) &&
        nav > 0 &&
        /^\d{4}-\d{2}-\d{2}$/.test(navDate)
      ) {
        const jzzzl = Number(latest?.JZZZL);
        const changePercent = Number.isFinite(jzzzl)
          ? roundRate(jzzzl / 100)
          : prevNav > 0
            ? roundRate((nav - prevNav) / prevNav)
            : 0;
        return {
          code,
          name: fallbackName || `基金 ${code}`,
          benchmarkId: fallbackBenchmarkId,
          nav: roundNav(nav),
          prevNav: roundNav(prevNav),
          changePercent,
          navDate,
          isLive: true,
        };
      }
    }
  } catch {
    // Fall through to pingzhongdata
  }

  // Fallback: pingzhongdata JS (also provides official fund name fS_name)
  try {
    const res = await CapacitorHttp.get({
      url: `https://fund.eastmoney.com/pingzhongdata/${encodeURIComponent(code)}.js`,
      headers: {
        Referer: 'https://fund.eastmoney.com/',
      },
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    const text = typeof res.data === 'string' ? res.data : '';
    if (!text) return null;
    return parsePingzhongDataScript(code, text, fallbackBenchmarkId);
  } catch {
    return null;
  }
}

// Serialized queue for browser JSONP <script> loading so window globals never collide
let jsonpQueue: Promise<unknown> = Promise.resolve();

interface EastmoneyWindow extends Window {
  fS_name?: string;
  fS_code?: string;
  Data_netWorthTrend?: Array<{ x?: number; y?: number; equityReturn?: number }>;
}

function fetchOtcNavWebJsonp(
  code: string,
  fallbackBenchmarkId: BenchmarkId
): Promise<OtcFundNavQuote | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  const task = (): Promise<OtcFundNavQuote | null> =>
    new Promise((resolve) => {
      const win = window as EastmoneyWindow;
      const prevName = win.fS_name;
      const prevCode = win.fS_code;
      const prevTrend = win.Data_netWorthTrend;

      win.fS_name = undefined;
      win.fS_code = undefined;
      win.Data_netWorthTrend = undefined;

      const script = document.createElement('script');
      script.src = `https://fund.eastmoney.com/pingzhongdata/${encodeURIComponent(
        code
      )}.js?v=${Date.now()}`;
      script.async = true;

      let settled = false;
      const finish = (result: OtcFundNavQuote | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        script.remove();
        win.fS_name = prevName;
        win.fS_code = prevCode;
        win.Data_netWorthTrend = prevTrend;
        resolve(result);
      };

      const timer = window.setTimeout(() => finish(null), 8000);

      script.onload = () => {
        const trend = win.Data_netWorthTrend;
        const name = win.fS_name;
        if (!Array.isArray(trend) || trend.length === 0) {
          finish(null);
          return;
        }
        const latest = trend[trend.length - 1];
        const prev = trend.length >= 2 ? trend[trend.length - 2] : latest;
        const nav = Number(latest?.y);
        const prevNav = Number(prev?.y) || nav;
        if (!Number.isFinite(nav) || nav <= 0) {
          finish(null);
          return;
        }
        const ts = Number(latest?.x);
        const navDate = Number.isFinite(ts)
          ? new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);

        const rawEquityReturn = Number(latest?.equityReturn);
        const changePercent = Number.isFinite(rawEquityReturn)
          ? roundRate(rawEquityReturn / 100)
          : prevNav > 0
            ? roundRate((nav - prevNav) / prevNav)
            : 0;

        finish({
          code,
          name: typeof name === 'string' && name.trim() ? name.trim() : `基金 ${code}`,
          benchmarkId: fallbackBenchmarkId,
          nav: roundNav(nav),
          prevNav: roundNav(prevNav),
          changePercent,
          navDate,
          isLive: true,
        });
      };

      script.onerror = () => finish(null);
      document.head.appendChild(script);
    });

  const next = jsonpQueue.then(task, task);
  jsonpQueue = next.catch(() => null);
  return next;
}

/**
 * Fetch official confirmed daily unit NAV for any 6-digit Chinese OTC fund code.
 * - On Android/iOS native: CapacitorHttp (zero CORS, direct Eastmoney API).
 * - On Web/PWA: serialized pingzhongdata JSONP (zero backend, zero holding upload).
 */
export async function fetchOfficialOtcFundNav(
  rawCode: string,
  fallbackBenchmarkId: BenchmarkId = 'SPX',
  fallbackName?: string
): Promise<OtcFundNavQuote | null> {
  const code = normalizeOtcCode(rawCode);
  if (!code) return null;

  if (Capacitor.isNativePlatform()) {
    return fetchOtcNavNative(code, fallbackBenchmarkId, fallbackName);
  }
  return fetchOtcNavWebJsonp(code, fallbackBenchmarkId);
}

/**
 * Fetch official NAVs for a list of OTC fund codes sequentially and return a map of fresh quotes.
 */
export async function fetchOfficialOtcFundNavBatch(
  requests: Array<{ code: string; benchmarkId: BenchmarkId; name?: string }>
): Promise<Record<string, OtcFundNavQuote>> {
  const result: Record<string, OtcFundNavQuote> = {};
  const seen = new Set<string>();

  for (const req of requests) {
    const code = normalizeOtcCode(req.code);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const quote = await fetchOfficialOtcFundNav(code, req.benchmarkId, req.name);
    if (quote) {
      result[code] = quote;
    }
  }
  return result;
}
