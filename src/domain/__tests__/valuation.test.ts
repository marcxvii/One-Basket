import { describe, expect, it } from 'vitest';
import type { PriceFeed } from '../../types/market';
import type { Account, Holding, TargetAllocation } from '../../types/portfolio';
import {
  buildOtcAnchor,
  computePortfolioSummary,
  valuateHolding,
} from '../valuation';

function createMockFeed(): PriceFeed {
  return {
    schemaVersion: 1,
    updatedAt: '2026-12-13T08:00:00.000Z',
    fxRates: {
      'USD/CNY': { rate: 7.2, prevRate: 7.0, changePercent: 0.0286 },
      'HKD/CNY': { rate: 0.92, prevRate: 0.92, changePercent: 0 },
      'JPY/CNY': { rate: 0.048, prevRate: 0.048, changePercent: 0 },
    },
    benchmarks: {
      SPX: { id: 'SPX', name: '标普500', indexAssetId: 'idx_spx', defaultFxPair: 'USD/CNY', color: '#6172f3' },
      NDX: { id: 'NDX', name: '纳指100', indexAssetId: 'idx_ndx', defaultFxPair: 'USD/CNY', color: '#8b5cf6' },
      NDXT: { id: 'NDXT', name: '纳斯达克科技', indexAssetId: 'idx_ndxt', defaultFxPair: 'USD/CNY', color: '#06b6d4' },
      N225: { id: 'N225', name: '日经225', indexAssetId: 'idx_n225', defaultFxPair: 'JPY/CNY', color: '#f97316' },
      CSI300: { id: 'CSI300', name: '沪深300', indexAssetId: 'idx_csi300', color: '#ef4444' },
      CSI500: { id: 'CSI500', name: '中证500', indexAssetId: 'idx_csi500', color: '#ec4899' },
      HSTECH: { id: 'HSTECH', name: '恒生科技', indexAssetId: 'idx_hstech', defaultFxPair: 'HKD/CNY', color: '#14b8a6' },
      GOLD: { id: 'GOLD', name: '黄金', indexAssetId: 'idx_gold', color: '#eab308' },
      CASH: { id: 'CASH', name: '现金/货基', color: '#64748b' },
    },
    assets: [
      { id: 'idx_spx', code: '^GSPC', name: '标普500指数', type: 'index', venue: 'US', benchmarkId: 'SPX', currency: 'USD', price: 6000, prevClose: 5880, changePercent: 0.0204, asOfDate: '2026-12-13' },
      { id: 'idx_csi300', code: '000300', name: '沪深300指数', type: 'index', venue: 'CN', benchmarkId: 'CSI300', currency: 'CNY', price: 4000, prevClose: 3960, changePercent: 0.0101, asOfDate: '2026-12-13' },
      { id: 'etf_voo', code: 'VOO', name: 'Vanguard S&P 500 ETF', type: 'etf', venue: 'US', benchmarkId: 'SPX', currency: 'USD', price: 550, prevClose: 540, changePercent: 0.0185, asOfDate: '2026-12-13' },
      { id: 'etf_510300', code: '510300', name: '华泰柏瑞沪深300ETF', type: 'etf', venue: 'CN', benchmarkId: 'CSI300', currency: 'CNY', price: 4.1, prevClose: 4.0, changePercent: 0.025, asOfDate: '2026-12-13' },
    ],
  };
}

describe('valuation engine', () => {
  it('valuates CN and US ETFs with FX conversion and daily PnL', () => {
    const feed = createMockFeed();
    const assetMap = new Map(feed.assets.map((a) => [a.id, a]));

    const usEtf: Holding = {
      id: 'h1',
      accountId: 'a1',
      kind: 'etf',
      name: 'VOO',
      code: 'VOO',
      assetId: 'etf_voo',
      benchmarkId: 'SPX',
      shares: 10,
      currency: 'USD',
      updatedAt: '2026-12-13T00:00:00Z',
    };

    const val = valuateHolding(usEtf, feed, assetMap);
    // 10 * 550 * 7.2 = 39600
    expect(val.marketValueCny).toBeCloseTo(39600, 4);
    // prev = 10 * 540 * 7.0 = 37800 => pnl = +1800
    expect(val.dailyPnlCny).toBeCloseTo(1800, 4);
    expect(val.dailyChangePercent).toBeCloseTo(1800 / 37800, 6);
  });

  it('valuates OTC fund using stateless index + FX anchor without drift and resets on calibration', () => {
    const feed = createMockFeed();
    const assetMap = new Map(feed.assets.map((a) => [a.id, a]));

    // Anchored when SPX was 5000 and USD/CNY was 7.0, anchorNav = 2.0
    const otcHolding: Holding = {
      id: 'h2',
      accountId: 'a1',
      kind: 'otc_fund',
      name: '博时标普500联接A',
      benchmarkId: 'SPX',
      shares: 1000,
      currency: 'CNY',
      otcAnchor: {
        benchmarkId: 'SPX',
        fxAffected: true,
        fxPair: 'USD/CNY',
        anchorNav: 2.0,
        anchorBenchmarkPrice: 5000,
        anchorFxRate: 7.0,
        anchoredAt: '2026-10-01T00:00:00Z',
      },
      updatedAt: '2026-10-01T00:00:00Z',
    };

    const val = valuateHolding(otcHolding, feed, assetMap);
    // estimatedNav = 2.0 * (6000 / 5000) * (7.2 / 7.0) = 2.468571...
    const expectedNav = 2.0 * (6000 / 5000) * (7.2 / 7.0);
    expect(val.unitPrice).toBeCloseTo(expectedNav, 6);
    expect(val.marketValueCny).toBeCloseTo(1000 * expectedNav, 4);

    // One-click calibration resets anchor to current market index & FX with real NAV 2.5000
    const calibrated: Holding = {
      ...otcHolding,
      shares: 1200,
      otcAnchor: buildOtcAnchor(feed, 'SPX', true, 2.5),
    };
    const calVal = valuateHolding(calibrated, feed, assetMap);
    expect(calVal.unitPrice).toBeCloseTo(2.5, 6);
    expect(calVal.marketValueCny).toBeCloseTo(3000, 4);
    expect(calVal.navSource).toBe('estimated');
  });

  it('prefers official confirmed daily NAV over benchmark estimation when 6-digit OTC code is present', () => {
    const feed = createMockFeed();
    feed.otcNavs = {
      '050025': {
        code: '050025',
        name: '博时标普500ETF联接A',
        benchmarkId: 'SPX',
        nav: 5.1106,
        prevNav: 5.2588,
        changePercent: -0.028181,
        navDate: '2026-12-10',
      },
    };
    const assetMap = new Map(feed.assets.map((a) => [a.id, a]));

    const holding: Holding = {
      id: 'h_otc_official',
      accountId: 'a1',
      kind: 'otc_fund',
      name: '博时标普500ETF联接A',
      code: '050025',
      benchmarkId: 'SPX',
      shares: 1000,
      currency: 'CNY',
      otcAnchor: buildOtcAnchor(feed, 'SPX', true, 2.0),
      updatedAt: '2026-10-01T00:00:00Z',
    };

    const val = valuateHolding(holding, feed, assetMap);
    expect(val.navSource).toBe('official');
    expect(val.unitPrice).toBeCloseTo(5.1106, 4);
    expect(val.marketValueCny).toBeCloseTo(5110.6, 2);
    expect(val.dailyPnlCny).toBeCloseTo(1000 * (5.1106 - 5.2588), 2);
    expect(val.priceAsOf).toBe('2026-12-10');
  });

  it('aggregates portfolio summary across accounts and 9 benchmark deviations', () => {
    const feed = createMockFeed();
    const accounts: Account[] = [
      { id: 'a1', name: '支付宝', platformType: 'alipay', sortOrder: 1, createdAt: '' },
      { id: 'a2', name: '华泰证券', platformType: 'cn_broker', sortOrder: 2, createdAt: '' },
    ];
    const holdings: Holding[] = [
      {
        id: 'h_cash',
        accountId: 'a1',
        kind: 'cash',
        name: '余额宝',
        benchmarkId: 'CASH',
        shares: 10000,
        currency: 'CNY',
        updatedAt: '',
      },
      {
        id: 'h_300',
        accountId: 'a2',
        kind: 'etf',
        name: '沪深300ETF',
        code: '510300',
        assetId: 'etf_510300',
        benchmarkId: 'CSI300',
        shares: 10000, // 10000 * 4.1 = 41000
        currency: 'CNY',
        updatedAt: '',
      },
    ];
    const targets: TargetAllocation[] = [
      { benchmarkId: 'CSI300', targetPercent: 80 },
      { benchmarkId: 'CASH', targetPercent: 20 },
    ];

    const summary = computePortfolioSummary(accounts, holdings, targets, feed);
    expect(summary.totalValueCny).toBeCloseTo(51000, 4);
    expect(summary.byAccount).toHaveLength(2);
    expect(summary.allocations).toHaveLength(9);

    const csi = summary.allocations.find((a) => a.benchmarkId === 'CSI300')!;
    expect(csi.currentPercent).toBeCloseTo((41000 / 51000) * 100, 4);
    expect(csi.deviationPercent).toBeCloseTo(csi.currentPercent - 80, 4);
  });
});
