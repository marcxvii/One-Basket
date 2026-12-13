import type { PriceFeed } from '../../types/market';
import { storageService } from '../storage';

export interface PriceFetchResult {
  feed: PriceFeed;
  source: 'network' | 'cache';
}

export async function loadPriceFeed(): Promise<PriceFetchResult> {
  try {
    const response = await fetch(`./prices.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const feed = (await response.json()) as PriceFeed;
    await storageService.saveCachedPriceFeed(feed);
    return { feed, source: 'network' };
  } catch (error) {
    const cached = await storageService.getCachedPriceFeed();
    if (cached) {
      return { feed: cached, source: 'cache' };
    }
    throw new Error(
      `无法加载行情数据且本地无缓存：${error instanceof Error ? error.message : String(error)}`
    );
  }
}
