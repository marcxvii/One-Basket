#!/usr/bin/env node
/**
 * Phase 2 Market Price Fetcher for One Basket (一篮子)
 * Zero external dependencies (requires Node.js 18+ with native fetch).
 * Primary sources:
 *   - FX rates: Frankfurter ECB API (with Yahoo Finance fallback)
 *   - Indices & ETFs (CN / HK / JP / US): Eastmoney Push2 API (with Yahoo Finance fallback)
 * Preserves previous values on per-symbol transient failures and writes public/prices.json.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT, 'public', 'prices.json');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Multi-source symbol map for all 8 core indices + US & CN ETFs.
 * Eastmoney secid prefixes:
 *   1.xxxxxx = Shanghai, 0.xxxxxx = Shenzhen, 124.xxx = HK Index, 118.xxx = SGE Gold
 *   100.xxx = Global Index, 105.xxx = NASDAQ, 107.xxx = NYSE Arca / ETF
 */
const SYMBOL_MAP = {
  // Core Indices
  IDX_SPX: { eastmoney: '100.SPX', yahoo: '^GSPC' },
  IDX_NDX: { eastmoney: '100.NDX100', yahoo: '^NDX' },
  IDX_NDXT: { yahoo: '^NDXT', eastmoney: '105.QTEC' },
  IDX_N225: { eastmoney: '100.N225', yahoo: '^N225' },
  IDX_CSI300: { eastmoney: '1.000300', yahoo: '000300.SS' },
  IDX_CSI500: { eastmoney: '1.000905', yahoo: '000905.SS' },
  IDX_HSTECH: { eastmoney: '124.HSTECH', yahoo: '^HSTECH' },
  IDX_AU9999: { eastmoney: '118.AU9999', goldUsdFallback: 'GC=F' },

  // US ETFs
  ETF_US_VOO: { eastmoney: '107.VOO', yahoo: 'VOO' },
  ETF_US_SPY: { eastmoney: '107.SPY', yahoo: 'SPY' },
  ETF_US_IVV: { eastmoney: '107.IVV', yahoo: 'IVV' },
  ETF_US_SPLG: { eastmoney: '107.SPYM', yahoo: 'SPLG' },
  ETF_US_QQQ: { eastmoney: '105.QQQ', yahoo: 'QQQ' },
  ETF_US_QQQM: { eastmoney: '105.QQQM', yahoo: 'QQQM' },
  ETF_US_QTEC: { eastmoney: '105.QTEC', yahoo: 'QTEC' },

  // China A-share ETFs — S&P 500
  ETF_CN_513500: { eastmoney: '1.513500', yahoo: '513500.SS' },
  ETF_CN_159612: { eastmoney: '0.159612', yahoo: '159612.SZ' },
  ETF_CN_513650: { eastmoney: '1.513650', yahoo: '513650.SS' },
  ETF_CN_159655: { eastmoney: '0.159655', yahoo: '159655.SZ' },
  // China A-share ETFs — Nasdaq 100
  ETF_CN_513100: { eastmoney: '1.513100', yahoo: '513100.SS' },
  ETF_CN_159941: { eastmoney: '0.159941', yahoo: '159941.SZ' },
  ETF_CN_513300: { eastmoney: '1.513300', yahoo: '513300.SS' },
  ETF_CN_159632: { eastmoney: '0.159632', yahoo: '159632.SZ' },
  ETF_CN_159659: { eastmoney: '0.159659', yahoo: '159659.SZ' },
  ETF_CN_159660: { eastmoney: '0.159660', yahoo: '159660.SZ' },
  ETF_CN_159501: { eastmoney: '0.159501', yahoo: '159501.SZ' },
  ETF_CN_159513: { eastmoney: '0.159513', yahoo: '159513.SZ' },
  ETF_CN_513110: { eastmoney: '1.513110', yahoo: '513110.SS' },
  ETF_CN_513390: { eastmoney: '1.513390', yahoo: '513390.SS' },
  ETF_CN_513870: { eastmoney: '1.513870', yahoo: '513870.SS' },
  ETF_CN_159696: { eastmoney: '0.159696', yahoo: '159696.SZ' },
  // China A-share ETFs — Nasdaq Tech & Others
  ETF_CN_159509: { eastmoney: '0.159509', yahoo: '159509.SZ' },
  ETF_CN_513520: { eastmoney: '1.513520', yahoo: '513520.SS' },
  ETF_CN_513880: { eastmoney: '1.513880', yahoo: '513880.SS' },
  ETF_CN_159866: { eastmoney: '0.159866', yahoo: '159866.SZ' },
  ETF_CN_510300: { eastmoney: '1.510300', yahoo: '510300.SS' },
  ETF_CN_159919: { eastmoney: '0.159919', yahoo: '159919.SZ' },
  ETF_CN_510500: { eastmoney: '1.510500', yahoo: '510500.SS' },
  ETF_CN_159922: { eastmoney: '0.159922', yahoo: '159922.SZ' },
  ETF_CN_513130: { eastmoney: '1.513130', yahoo: '513130.SS' },
  ETF_CN_513180: { eastmoney: '1.513180', yahoo: '513180.SS' },
  ETF_CN_159740: { eastmoney: '0.159740', yahoo: '159740.SZ' },
  ETF_CN_518880: { eastmoney: '1.518880', yahoo: '518880.SS' },
  ETF_CN_159934: { eastmoney: '0.159934', yahoo: '159934.SZ' },
  ETF_CN_159937: { eastmoney: '0.159937', yahoo: '159937.SZ' },
};

function resolveSymbolSpec(asset) {
  if (SYMBOL_MAP[asset.id]) return SYMBOL_MAP[asset.id];
  // Auto-derive fetch spec for any extra CN/US ETF added to public/prices.json
  if (asset.type === 'etf' && asset.venue === 'CN' && /^\d{6}$/.test(asset.code)) {
    const isShanghai = asset.code.startsWith('5') || asset.code.startsWith('6');
    return {
      eastmoney: `${isShanghai ? '1' : '0'}.${asset.code}`,
      yahoo: `${asset.code}.${isShanghai ? 'SS' : 'SZ'}`,
    };
  }
  if (asset.type === 'etf' && asset.venue === 'US' && /^[A-Z0-9.-]{1,10}$/i.test(asset.code)) {
    const ticker = asset.code.toUpperCase();
    return {
      eastmoney: `107.${ticker}`,
      yahoo: ticker,
    };
  }
  return null;
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch USD/CNY, HKD/CNY, JPY/CNY from Frankfurter ECB API (last 10 days for prevClose).
 */
async function fetchFxRatesFromFrankfurter() {
  const start = new Date(Date.now() - 10 * 86400 * 1000).toISOString().slice(0, 10);
  const url = `https://api.frankfurter.dev/v1/${start}..?base=CNY&symbols=USD,HKD,JPY`;
  const data = await fetchJson(url);
  const ratesByDate = data?.rates;
  if (!ratesByDate || typeof ratesByDate !== 'object') {
    throw new Error('Invalid Frankfurter response');
  }
  const dates = Object.keys(ratesByDate).sort();
  if (dates.length === 0) throw new Error('Empty Frankfurter date series');

  const latest = ratesByDate[dates.at(-1)];
  const prev = dates.length >= 2 ? ratesByDate[dates.at(-2)] : latest;

  const result = {};
  for (const cur of ['USD', 'HKD', 'JPY']) {
    const curPerCnyNow = latest?.[cur];
    const curPerCnyPrev = prev?.[cur] ?? curPerCnyNow;
    if (curPerCnyNow > 0 && curPerCnyPrev > 0) {
      const rate = 1 / curPerCnyNow;
      const prevRate = 1 / curPerCnyPrev;
      result[`${cur}/CNY`] = {
        rate: Number(rate.toFixed(4)),
        prevRate: Number(prevRate.toFixed(4)),
        changePercent: roundRate((rate - prevRate) / prevRate),
      };
    }
  }
  return result;
}

async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1d&range=5d`;
  const data = await fetchJson(url);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty Yahoo result for ${symbol}`);

  const meta = result.meta ?? {};
  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
  );
  const timestamps = result.timestamp ?? [];

  const price =
    typeof meta.regularMarketPrice === 'number' && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : closes.at(-1);

  let prevClose =
    typeof meta.chartPreviousClose === 'number' && meta.chartPreviousClose > 0
      ? meta.chartPreviousClose
      : closes.length >= 2
        ? closes.at(-2)
        : price;

  if (closes.length >= 2) {
    const lastClose = closes.at(-1);
    const secondLast = closes.at(-2);
    if (Math.abs(price - lastClose) / lastClose < 0.0005 && secondLast > 0) {
      prevClose = secondLast;
    } else if (lastClose > 0 && Math.abs(price - lastClose) / lastClose >= 0.0005) {
      prevClose = lastClose;
    }
  }

  if (!price || !Number.isFinite(price)) {
    throw new Error(`Invalid price for ${symbol}`);
  }

  const tsSec = meta.regularMarketTime ?? timestamps.at(-1);
  const asOfDate = tsSec
    ? new Date(tsSec * 1000).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  return {
    price: roundPrice(price),
    prevClose: roundPrice(prevClose || price),
    changePercent: prevClose > 0 ? roundRate((price - prevClose) / prevClose) : 0,
    asOfDate,
  };
}

async function fetchEastmoneyQuote(secid) {
  const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${encodeURIComponent(
    secid
  )}&fields=f43,f60,f59,f58`;
  const data = await fetchJson(url);
  const d = data?.data;
  if (!d || typeof d.f43 !== 'number' || d.f43 <= 0) {
    throw new Error(`Empty Eastmoney quote for ${secid}`);
  }
  const decimals = typeof d.f59 === 'number' && d.f59 >= 0 ? d.f59 : 2;
  const scale = 10 ** decimals;
  const price = d.f43 / scale;
  const prevClose = typeof d.f60 === 'number' && d.f60 > 0 ? d.f60 / scale : price;
  return {
    price: roundPrice(price),
    prevClose: roundPrice(prevClose),
    changePercent: prevClose > 0 ? roundRate((price - prevClose) / prevClose) : 0,
    asOfDate: new Date().toISOString().slice(0, 10),
  };
}

/**
 * Fetch official confirmed daily unit NAV (单位净值, never intraday estimate)
 * for a 6-digit Chinese OTC fund code.
 * Primary: Eastmoney f10/lsjz API; Fallback: pingzhongdata/{code}.js
 */
async function fetchOtcFundOfficialNav(code) {
  // Primary: Eastmoney official historical NAV API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const url = `https://api.fund.eastmoney.com/f10/lsjz?fundCode=${encodeURIComponent(
        code
      )}&pageIndex=1&pageSize=2`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Referer: 'https://fundf10.eastmoney.com/',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const list = json?.Data?.LSJZList;
      if (Array.isArray(list) && list.length > 0) {
        const latest = list[0];
        const prev = list[1];
        const nav = Number(latest?.DWJZ);
        const prevNav = Number(prev?.DWJZ) || nav;
        const navDate = String(latest?.FSRQ ?? '').slice(0, 10);
        if (Number.isFinite(nav) && nav > 0 && /^\d{4}-\d{2}-\d{2}$/.test(navDate)) {
          const jzzzl = Number(latest?.JZZZL);
          const changePercent = Number.isFinite(jzzzl)
            ? roundRate(jzzzl / 100)
            : prevNav > 0
              ? roundRate((nav - prevNav) / prevNav)
              : 0;
          return {
            nav: Number(nav.toFixed(4)),
            prevNav: Number(prevNav.toFixed(4)),
            changePercent,
            navDate,
          };
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to pingzhongdata
  }

  // Fallback: Eastmoney pingzhongdata JS (contains official Data_netWorthTrend)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const url = `https://fund.eastmoney.com/pingzhongdata/${encodeURIComponent(code)}.js`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Referer: 'https://fund.eastmoney.com/' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const trendMatch = text.match(/var\s+Data_netWorthTrend\s*=\s*(\[[\s\S]*?\]);/);
    if (!trendMatch) throw new Error('No Data_netWorthTrend');
    const trend = JSON.parse(trendMatch[1]);
    if (!Array.isArray(trend) || trend.length === 0) {
      throw new Error('Empty netWorthTrend');
    }
    const latest = trend[trend.length - 1];
    const prev = trend.length >= 2 ? trend[trend.length - 2] : latest;
    const nav = Number(latest?.y);
    const prevNav = Number(prev?.y) || nav;
    const ts = Number(latest?.x);
    if (!Number.isFinite(nav) || nav <= 0) throw new Error('Invalid NAV');
    // Eastmoney timestamps are UTC+8 midnight; shift +8h before ISO date slice
    const navDate = Number.isFinite(ts)
      ? new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    return {
      nav: Number(nav.toFixed(4)),
      prevNav: Number(prevNav.toFixed(4)),
      changePercent: prevNav > 0 ? roundRate((nav - prevNav) / prevNav) : 0,
      navDate,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMarketSignals() {
  const signals = {};

  // 1. Live US Index Futures (ES & NQ) via Sina Finance (primary) with Yahoo fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('https://hq.sinajs.cn/list=hf_ES,hf_NQ', {
        headers: { 'User-Agent': USER_AGENT, Referer: 'https://finance.sina.com.cn/' },
        signal: controller.signal,
      });
      if (res.ok) {
        const text = await res.text();
        for (const [varName, key, symbol, name] of [
          ['hf_ES', 'esFutures', 'ES', '标普期指'],
          ['hf_NQ', 'nqFutures', 'NQ', '纳指期指'],
        ]) {
          const m = text.match(new RegExp(`var\\s+hq_str_${varName}\\s*=\\s*"([^"]+)"`));
          if (m) {
            const p = m[1].split(',');
            const value = Number(p[0]);
            const prevClose = Number(p[7]) || Number(p[8]) || value;
            if (Number.isFinite(value) && value > 0) {
              signals[key] = {
                symbol,
                name,
                value: Number(value.toFixed(2)),
                prevClose: Number(prevClose.toFixed(2)),
                changePercent:
                  prevClose > 0 ? roundRate((value - prevClose) / prevClose) : 0,
                updatedAt: p[12] ? `${p[12]} ${p[6] || ''}`.trim() : new Date().toISOString().slice(0, 10),
              };
            }
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fallback below
  }

  if (!signals.esFutures) {
    try {
      const q = await fetchYahooQuote('ES=F');
      signals.esFutures = {
        symbol: 'ES',
        name: '标普期指',
        value: q.price,
        prevClose: q.prevClose,
        changePercent: q.changePercent,
        updatedAt: q.asOfDate,
      };
    } catch {
      // keep previous
    }
  }
  if (!signals.nqFutures) {
    try {
      const q = await fetchYahooQuote('NQ=F');
      signals.nqFutures = {
        symbol: 'NQ',
        name: '纳指期指',
        value: q.price,
        prevClose: q.prevClose,
        changePercent: q.changePercent,
        updatedAt: q.asOfDate,
      };
    } catch {
      // keep previous
    }
  }

  // 2. CBOE VIX via Eastmoney -> Yahoo -> Tencent fallback
  try {
    const q = await fetchEastmoneyQuote('100.VIX');
    signals.vix = {
      symbol: 'VIX',
      name: 'VIX 恐慌指数',
      value: q.price,
      prevClose: q.prevClose,
      changePercent: q.changePercent,
      updatedAt: q.asOfDate,
    };
  } catch {
    try {
      const q = await fetchYahooQuote('^VIX');
      signals.vix = {
        symbol: 'VIX',
        name: 'VIX 恐慌指数',
        value: q.price,
        prevClose: q.prevClose,
        changePercent: q.changePercent,
        updatedAt: q.asOfDate,
      };
    } catch {
      try {
        const res = await fetch('https://qt.gtimg.cn/q=us.VIX', {
          headers: { 'User-Agent': USER_AGENT },
        });
        if (res.ok) {
          const text = await res.text();
          const p = text.split('~');
          const value = Number(p[3]);
          const prevClose = Number(p[4]) || value;
          if (Number.isFinite(value) && value > 0) {
            signals.vix = {
              symbol: 'VIX',
              name: 'VIX 恐慌指数',
              value: Number(value.toFixed(2)),
              prevClose: Number(prevClose.toFixed(2)),
              changePercent:
                prevClose > 0 ? roundRate((value - prevClose) / prevClose) : 0,
              updatedAt: p[30] || new Date().toISOString().slice(0, 10),
            };
          }
        }
      } catch {
        // keep previous
      }
    }
  }

  return signals;
}

function roundPrice(n) {
  if (n >= 100) return Number(n.toFixed(2));
  if (n >= 10) return Number(n.toFixed(3));
  return Number(n.toFixed(4));
}

function roundRate(n) {
  return Number(n.toFixed(6));
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const raw = await fs.readFile(OUTPUT_PATH, 'utf-8');
  const feed = JSON.parse(raw);

  let fxUpdated = 0;
  let assetsUpdated = 0;
  let assetsKept = 0;
  let otcUpdated = 0;
  let otcKept = 0;

  console.log('[one-basket] Fetching FX rates...');
  try {
    const fxMap = await fetchFxRatesFromFrankfurter();
    for (const [pair, quote] of Object.entries(fxMap)) {
      feed.fxRates[pair] = quote;
      fxUpdated++;
      console.log(`  ✓ ${pair}: ${quote.rate} (${(quote.changePercent * 100).toFixed(2)}%)`);
    }
  } catch (err) {
    console.warn(`  ! Frankfurter FX failed (${err.message}), trying Yahoo fallback...`);
    for (const [pair, sym] of [
      ['USD/CNY', 'CNY=X'],
      ['HKD/CNY', 'HKDCNY=X'],
      ['JPY/CNY', 'JPYCNY=X'],
    ]) {
      try {
        const q = await fetchYahooQuote(sym);
        feed.fxRates[pair] = {
          rate: roundPrice(q.price),
          prevRate: roundPrice(q.prevClose),
          changePercent: q.changePercent,
        };
        fxUpdated++;
      } catch {
        console.warn(`  ! Keeping previous ${pair}`);
      }
    }
  }

  const usdCnyRate = feed.fxRates['USD/CNY']?.rate ?? 7.25;
  const usdCnyPrev = feed.fxRates['USD/CNY']?.prevRate ?? usdCnyRate;

  console.log('[one-basket] Fetching indices & ETFs...');
  for (const asset of feed.assets) {
    const spec = resolveSymbolSpec(asset);
    if (!spec) continue;

    let quote = null;

    if (spec.eastmoney) {
      try {
        quote = await fetchEastmoneyQuote(spec.eastmoney);
      } catch {
        // Silent fallback to Yahoo
      }
    }

    if (!quote && spec.yahoo) {
      try {
        quote = await fetchYahooQuote(spec.yahoo);
      } catch {
        // Silent fallback
      }
    }

    if (!quote && spec.goldUsdFallback) {
      try {
        const g = await fetchYahooQuote(spec.goldUsdFallback);
        const cnyPerGramNow = (g.price * usdCnyRate) / 31.1034768;
        const cnyPerGramPrev = (g.prevClose * usdCnyPrev) / 31.1034768;
        quote = {
          price: roundPrice(cnyPerGramNow),
          prevClose: roundPrice(cnyPerGramPrev),
          changePercent:
            cnyPerGramPrev > 0
              ? roundRate((cnyPerGramNow - cnyPerGramPrev) / cnyPerGramPrev)
              : 0,
          asOfDate: g.asOfDate,
        };
      } catch {
        // Keep previous
      }
    }

    if (quote) {
      asset.price = quote.price;
      asset.prevClose = quote.prevClose;
      asset.changePercent = quote.changePercent;
      asset.asOfDate = quote.asOfDate;
      assetsUpdated++;
      console.log(
        `  ✓ ${asset.code.padEnd(7)} ${asset.name}: ${quote.price} (${(
          quote.changePercent * 100
        ).toFixed(2)}%)`
      );
    } else {
      assetsKept++;
      console.warn(`  ! Keeping previous price for ${asset.code}`);
    }

    await sleep(80);
  }

  // Fetch official confirmed daily NAVs for built-in OTC funds
  const otcEntries = Object.values(feed.otcNavs ?? {});
  if (otcEntries.length > 0) {
    console.log('[one-basket] Fetching OTC fund official NAVs...');
    for (const item of otcEntries) {
      try {
        const q = await fetchOtcFundOfficialNav(item.code);
        item.nav = q.nav;
        item.prevNav = q.prevNav;
        item.changePercent = q.changePercent;
        item.navDate = q.navDate;
        otcUpdated++;
        console.log(
          `  ✓ ${item.code} ${item.name}: ${q.nav} (${q.navDate}, ${(
            q.changePercent * 100
          ).toFixed(2)}%)`
        );
      } catch {
        otcKept++;
        console.warn(`  ! Keeping previous NAV for OTC ${item.code}`);
      }
      await sleep(80);
    }
  }

  // Fetch market signals (VIX + US Index Futures ES / NQ)
  console.log('[one-basket] Fetching market signals (VIX / ES / NQ)...');
  const fetchedSignals = await fetchMarketSignals();
  feed.marketSignals = {
    ...(feed.marketSignals ?? {}),
    ...fetchedSignals,
  };
  for (const q of Object.values(fetchedSignals)) {
    console.log(
      `  ✓ ${q.symbol.padEnd(4)} ${q.name}: ${q.value} (${(
        q.changePercent * 100
      ).toFixed(2)}%)`
    );
  }

  if (fxUpdated === 0 && assetsUpdated === 0 && otcUpdated === 0 && Object.keys(fetchedSignals).length === 0) {
    throw new Error('All market data sources failed; aborting write to preserve existing prices.json');
  }

  feed.updatedAt = new Date().toISOString();
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(feed, null, 2)}\n`, 'utf-8');

  console.log(
    `\n[one-basket] Done. Updated FX=${fxUpdated}/3, Assets=${assetsUpdated}/${feed.assets.length} (kept=${assetsKept}), OTC=${otcUpdated}/${otcEntries.length} (kept=${otcKept}).`
  );
}

main().catch((err) => {
  console.error('[one-basket] Fatal error:', err);
  process.exit(1);
});
