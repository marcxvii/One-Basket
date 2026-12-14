import { describe, expect, it } from 'vitest';
import type { PriceFeed } from '../../types/market';
import {
  buildCustomAssetId,
  buildCustomEtfAsset,
  mergePriceFeedWithCustomAssets,
} from '../customAssets';
import { parsePingzhongDataScript } from '../../services/market/otcNavService';
import { valuateHolding } from '../valuation';

const baseFeed: PriceFeed = {
  schemaVersion: 1,
  updatedAt: '2026-12-14T00:00:00Z',
  fxRates: {
    'USD/CNY': { rate: 7.0, prevRate: 7.0, changePercent: 0 },
    'HKD/CNY': { rate: 0.9, prevRate: 0.9, changePercent: 0 },
    'JPY/CNY': { rate: 0.045, prevRate: 0.045, changePercent: 0 },
  },
  benchmarks: {
    SPX: { id: 'SPX', name: '标普500', indexAssetId: 'IDX_SPX', defaultFxPair: 'USD/CNY', color: '#2563eb' },
    NDX: { id: 'NDX', name: '纳指100', indexAssetId: 'IDX_NDX', defaultFxPair: 'USD/CNY', color: '#7c3aed' },
    NDXT: { id: 'NDXT', name: '纳斯达克科技', indexAssetId: 'IDX_NDXT', defaultFxPair: 'USD/CNY', color: '#0891b2' },
    N225: { id: 'N225', name: '日经225', indexAssetId: 'IDX_N225', defaultFxPair: 'JPY/CNY', color: '#ea580c' },
    CSI300: { id: 'CSI300', name: '沪深300', indexAssetId: 'IDX_CSI300', color: '#dc2626' },
    CSI500: { id: 'CSI500', name: '中证500', indexAssetId: 'IDX_CSI500', color: '#e11d48' },
    HSTECH: { id: 'HSTECH', name: '恒生科技', indexAssetId: 'IDX_HSTECH', defaultFxPair: 'HKD/CNY', color: '#0d9488' },
    GOLD: { id: 'GOLD', name: '黄金', indexAssetId: 'IDX_AU9999', color: '#d97706' },
    CASH: { id: 'CASH', name: '现金', color: '#64748b' },
  },
  assets: [
    {
      id: 'ETF_CN_159655',
      code: '159655',
      name: '华夏标普ETF',
      type: 'etf',
      venue: 'CN',
      benchmarkId: 'SPX',
      currency: 'CNY',
      price: 1.725,
      prevClose: 1.7,
      changePercent: 0.0147,
      asOfDate: '2026-12-14',
    },
  ],
};

describe('customAssets domain', () => {
  it('builds canonical CN & US custom ETF assets and tracks price updates', () => {
    const cn = buildCustomEtfAsset({
      code: '512890',
      name: '红利低波ETF',
      venue: 'CN',
      benchmarkId: 'CSI300',
      price: 1.12,
    });
    expect(cn.id).toBe(buildCustomAssetId('CN', '512890'));
    expect(cn.currency).toBe('CNY');
    expect(cn.isCustom).toBe(true);
    expect(cn.price).toBe(1.12);

    const updated = buildCustomEtfAsset(
      {
        code: '512890',
        name: '红利低波ETF',
        venue: 'CN',
        benchmarkId: 'CSI300',
        price: 1.176,
      },
      cn
    );
    expect(updated.id).toBe(cn.id);
    expect(updated.prevClose).toBe(1.12);
    expect(updated.changePercent).toBeCloseTo(0.05, 4);
  });

  it('merges custom ETFs into PriceFeed without duplicating built-in codes and valuates them', () => {
    const dupBuiltIn = buildCustomEtfAsset({
      code: '159655',
      name: '手动重复华夏标普',
      venue: 'CN',
      benchmarkId: 'SPX',
      price: 1.5,
    });
    const usBond = buildCustomEtfAsset({
      code: 'tlt',
      name: '美国20年期国债ETF',
      venue: 'US',
      benchmarkId: 'SPX',
      price: 90,
    });

    const merged = mergePriceFeedWithCustomAssets(baseFeed, [dupBuiltIn, usBond]);
    expect(merged.assets).toHaveLength(2);
    expect(merged.assets.find((a) => a.code === '159655')?.name).toBe('华夏标普ETF');
    const mergedTlt = merged.assets.find((a) => a.code === 'TLT');
    expect(mergedTlt?.isCustom).toBe(true);
    expect(mergedTlt?.currency).toBe('USD');

    const assetMap = new Map(merged.assets.map((a) => [a.id, a]));
    const val = valuateHolding(
      {
        id: 'h_tlt',
        accountId: 'acc_us',
        kind: 'etf',
        name: usBond.name,
        code: usBond.code,
        assetId: usBond.id,
        benchmarkId: 'SPX',
        shares: 10,
        currency: 'USD',
        updatedAt: '2026-12-14T00:00:00Z',
      },
      merged,
      assetMap
    );
    // 10 shares * $90 * 7.0 USD/CNY = 6300 CNY
    expect(val.marketValueCny).toBeCloseTo(6300, 2);
  });

  it('parses pingzhongdata official confirmed NAV and merges newer live OTC NAVs into feed', () => {
    const sampleScript = `
      var fS_name = "天弘纳斯达克100指数发起(QDII)D";
      var fS_code = "022525";
      var Data_netWorthTrend = [{"x":1765296000000,"y":1.8225},{"x":1765382400000,"y":1.7657}];
    `;
    const parsed = parsePingzhongDataScript('022525', sampleScript, 'NDX');
    expect(parsed).not.toBeNull();
    expect(parsed?.name).toBe('天弘纳斯达克100指数发起(QDII)D');
    expect(parsed?.nav).toBeCloseTo(1.7657, 4);
    expect(parsed?.prevNav).toBeCloseTo(1.8225, 4);
    expect(parsed?.isLive).toBe(true);

    const feedWithOtc = {
      ...baseFeed,
      otcNavs: {
        '022525': {
          code: '022525',
          name: '天弘纳斯达克100指数D',
          benchmarkId: 'NDX' as const,
          nav: 1.7,
          prevNav: 1.7,
          changePercent: 0,
          navDate: '2025-12-01',
        },
      },
    };
    const merged = mergePriceFeedWithCustomAssets(feedWithOtc, [], {
      '022525': parsed!,
    });
    expect(merged.otcNavs?.['022525']?.nav).toBeCloseTo(1.7657, 4);
    expect(merged.otcNavs?.['022525']?.name).toBe('天弘纳斯达克100指数D');
  });
});
