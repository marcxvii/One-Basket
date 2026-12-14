import type {
  BenchmarkId,
  MarketAsset,
  MarketSignals,
  OtcFundNavQuote,
  PriceFeed,
} from '../types/market';

export interface CustomEtfInput {
  code: string;
  name: string;
  venue: 'CN' | 'US';
  benchmarkId: BenchmarkId;
  price: number;
}

/**
 * Normalize a user-entered ETF code into a canonical local custom asset ID.
 */
export function buildCustomAssetId(venue: 'CN' | 'US', rawCode: string): string {
  const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, '');
  return `ETF_CUSTOM_${venue}_${cleanCode}`;
}

/**
 * Construct a valid MarketAsset for a user-defined local ETF.
 */
export function buildCustomEtfAsset(
  input: CustomEtfInput,
  existing?: MarketAsset
): MarketAsset {
  const code = input.code.trim().toUpperCase();
  const safePrice = Number.isFinite(input.price) && input.price > 0 ? Number(input.price.toFixed(4)) : 1;
  const prevClose =
    existing && existing.price > 0 && existing.price !== safePrice
      ? existing.price
      : existing?.prevClose ?? safePrice;
  const changePercent =
    prevClose > 0 ? Number(((safePrice - prevClose) / prevClose).toFixed(6)) : 0;

  return {
    id: existing?.id ?? buildCustomAssetId(input.venue, code),
    code,
    name: input.name.trim() || `${code} ETF`,
    type: 'etf',
    venue: input.venue,
    benchmarkId: input.benchmarkId,
    currency: input.venue === 'US' ? 'USD' : 'CNY',
    price: safePrice,
    prevClose,
    changePercent,
    asOfDate: new Date().toISOString().slice(0, 10),
    isCustom: true,
  };
}

/**
 * Merge built-in PriceFeed with user-defined local custom ETFs and client-fetched live OTC NAVs.
 * - Built-in ETFs always take precedence if a matching id or (venue, code) exists officially.
 * - For OTC fund NAVs, whichever quote has a valid nav (>0) and newer navDate wins.
 */
export function mergePriceFeedWithCustomAssets(
  baseFeed: PriceFeed,
  customAssets: MarketAsset[],
  liveOtcNavs?: Record<string, OtcFundNavQuote>,
  liveSignals?: MarketSignals | null
): PriceFeed {
  let nextAssets = baseFeed.assets;

  if (customAssets && customAssets.length > 0) {
    const builtInIds = new Set(baseFeed.assets.map((a) => a.id));
    const builtInVenueCodes = new Set(
      baseFeed.assets
        .filter((a) => a.type === 'etf')
        .map((a) => `${a.venue}:${a.code.toUpperCase()}`)
    );

    const extra: MarketAsset[] = [];
    for (const item of customAssets) {
      const key = `${item.venue}:${item.code.toUpperCase()}`;
      if (builtInIds.has(item.id) || builtInVenueCodes.has(key)) {
        continue;
      }
      extra.push({ ...item, isCustom: true });
    }

    if (extra.length > 0) {
      nextAssets = [...baseFeed.assets, ...extra];
    }
  }

  let nextOtcNavs = baseFeed.otcNavs;
  if (liveOtcNavs && Object.keys(liveOtcNavs).length > 0) {
    const merged: Record<string, OtcFundNavQuote> = { ...(baseFeed.otcNavs ?? {}) };
    for (const [code, live] of Object.entries(liveOtcNavs)) {
      if (!live || !(live.nav > 0)) continue;
      const existing = merged[code];
      if (
        !existing ||
        !(existing.nav > 0) ||
        (live.navDate && (!existing.navDate || live.navDate >= existing.navDate))
      ) {
        merged[code] = {
          ...existing,
          ...live,
          // Keep curated Chinese display name & benchmarkId if already in built-in catalog
          name: existing?.name || live.name,
          benchmarkId: existing?.benchmarkId ?? live.benchmarkId,
        };
      }
    }
    nextOtcNavs = merged;
  }

  const nextSignals =
    liveSignals && Object.keys(liveSignals).length > 0
      ? { ...(baseFeed.marketSignals ?? {}), ...liveSignals }
      : baseFeed.marketSignals;

  if (
    nextAssets === baseFeed.assets &&
    nextOtcNavs === baseFeed.otcNavs &&
    nextSignals === baseFeed.marketSignals
  ) {
    return baseFeed;
  }

  return {
    ...baseFeed,
    assets: nextAssets,
    otcNavs: nextOtcNavs,
    marketSignals: nextSignals,
  };
}
