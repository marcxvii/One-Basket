import type { PriceFeed } from '../../types/market';
import { storageService } from '../storage';

export type PriceSource = 'remote' | 'bundled' | 'cache';

export interface PriceFetchResult {
  feed: PriceFeed;
  source: PriceSource;
}

const DEFAULT_REMOTE_PRICE_URLS = [
  'https://raw.githubusercontent.com/marcxvii/One-Basket/main/public/prices.json',
  'https://cdn.jsdelivr.net/gh/marcxvii/One-Basket@main/public/prices.json',
];

const REMOTE_TIMEOUT_MS = 6000;

function getRemotePriceUrls(): string[] {
  const customUrl = import.meta.env.VITE_REMOTE_PRICE_URL?.trim();
  return customUrl
    ? [customUrl, ...DEFAULT_REMOTE_PRICE_URLS]
    : DEFAULT_REMOTE_PRICE_URLS;
}

function isValidPriceFeed(data: unknown): data is PriceFeed {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<PriceFeed>;
  return (
    typeof candidate.updatedAt === 'string' &&
    Boolean(candidate.fxRates && typeof candidate.fxRates === 'object') &&
    Boolean(candidate.assets && typeof candidate.assets === 'object')
  );
}

function parseTimestamp(iso: string | undefined): number {
  if (!iso) return 0;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? 0 : ts;
}

/**
 * Merge a remote PriceFeed with the locally bundled ./prices.json so newly added
 * built-in ETFs or OTC fund NAVs in the app bundle are never lost if remote/CDN is older.
 */
function mergeRemoteWithBundled(remote: PriceFeed, bundled: PriceFeed): PriceFeed {
  const remoteAssetIds = new Set(remote.assets.map((a) => a.id));
  const missingAssets = bundled.assets.filter((a) => !remoteAssetIds.has(a.id));

  const mergedOtcNavs = { ...(bundled.otcNavs ?? {}) };
  for (const [code, rQuote] of Object.entries(remote.otcNavs ?? {})) {
    const bQuote = mergedOtcNavs[code];
    if (
      !bQuote ||
      !(bQuote.nav > 0) ||
      (rQuote.nav > 0 && (!bQuote.navDate || rQuote.navDate >= bQuote.navDate))
    ) {
      mergedOtcNavs[code] = rQuote;
    }
  }

  return {
    ...remote,
    assets: missingAssets.length > 0 ? [...remote.assets, ...missingAssets] : remote.assets,
    otcNavs: Object.keys(mergedOtcNavs).length > 0 ? mergedOtcNavs : remote.otcNavs,
  };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number
): Promise<PriceFeed> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data: unknown = await response.json();
    if (!isValidPriceFeed(data)) {
      throw new Error('行情 JSON 格式无效');
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function loadPriceFeed(): Promise<PriceFetchResult> {
  const errors: string[] = [];

  // Pre-load locally bundled ./prices.json (fast local read)
  const bundled = await fetchJsonWithTimeout('./prices.json', 4000).catch((err) => {
    errors.push(
      `bundled(./prices.json): ${err instanceof Error ? err.message : String(err)}`
    );
    return null;
  });

  // In local Vite dev mode, prefer local public/prices.json so local catalog changes take effect immediately
  if (import.meta.env.DEV && bundled) {
    await storageService.saveCachedPriceFeed(bundled);
    return { feed: bundled, source: 'bundled' };
  }

  // 1. 优先从远程静态行情源拉取最新 prices.json（支持 App / 桌面端免发版每日更新）
  for (const url of getRemotePriceUrls()) {
    try {
      const remote = await fetchJsonWithTimeout(url, REMOTE_TIMEOUT_MS);
      const feed = bundled ? mergeRemoteWithBundled(remote, bundled) : remote;
      await storageService.saveCachedPriceFeed(feed);
      return { feed, source: 'remote' };
    } catch (err) {
      errors.push(
        `remote(${url}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 2. 远程不可达时，读取本地 IndexedDB 缓存与打包内置 ./prices.json，择新使用
  const cached = await storageService.getCachedPriceFeed().catch(() => null);

  if (bundled) {
    if (
      cached &&
      parseTimestamp(cached.updatedAt) > parseTimestamp(bundled.updatedAt)
    ) {
      return { feed: mergeRemoteWithBundled(cached, bundled), source: 'cache' };
    }
    await storageService.saveCachedPriceFeed(bundled);
    return { feed: bundled, source: 'bundled' };
  }

  // 3. 兜底使用 IndexedDB 离线缓存
  if (cached) {
    return { feed: cached, source: 'cache' };
  }

  throw new Error(`无法加载行情数据且本地无缓存：${errors.join(' | ')}`);
}
