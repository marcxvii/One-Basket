import type { BenchmarkId, MarketAsset, PriceFeed } from '../types/market';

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
 * Merge built-in PriceFeed with user-defined local custom ETFs.
 * Built-in assets always take precedence if a matching id or same (venue, code) is later added officially.
 */
export function mergePriceFeedWithCustomAssets(
  baseFeed: PriceFeed,
  customAssets: MarketAsset[]
): PriceFeed {
  if (!customAssets || customAssets.length === 0) return baseFeed;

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

  if (extra.length === 0) return baseFeed;

  return {
    ...baseFeed,
    assets: [...baseFeed.assets, ...extra],
  };
}
