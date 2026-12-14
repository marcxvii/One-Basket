import { describe, expect, it } from 'vitest';
import type { PriceFeed } from '../../types/market';
import type { Account, Holding, TargetAllocation, TradeRule } from '../../types/portfolio';
import { computeCostBasisFromReturn, computePortfolioSummary } from '../valuation';
import { computeCategoryReturnStats, evaluateTradeRules } from '../signals';

const mockFeed: PriceFeed = {
  schemaVersion: 1,
  updatedAt: '2026-12-14T06:00:00Z',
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
    { id: 'IDX_SPX', code: 'SPX', name: '标普500指数', type: 'index', venue: 'US', benchmarkId: 'SPX', currency: 'USD', price: 6400, prevClose: 6500, changePercent: -0.0154, asOfDate: '2026-12-13' },
    { id: 'IDX_NDX', code: 'NDX', name: '纳斯达克100指数', type: 'index', venue: 'US', benchmarkId: 'NDX', currency: 'USD', price: 26000, prevClose: 25800, changePercent: 0.0078, asOfDate: '2026-12-13' },
    { id: 'ETF_CN_513100', code: '513100', name: '国泰纳指ETF', type: 'etf', venue: 'CN', benchmarkId: 'NDX', currency: 'CNY', price: 2.0, prevClose: 2.0, changePercent: 0, asOfDate: '2026-12-13' },
  ],
  otcNavs: {
    '270042': {
      code: '270042',
      name: '广发纳指联接A',
      benchmarkId: 'NDX',
      nav: 5.0,
      prevNav: 5.0,
      changePercent: 0,
      navDate: '2026-12-13',
    },
  },
  marketSignals: {
    vix: { symbol: 'VIX', name: 'VIX 恐慌指数', value: 31.5, prevClose: 28.0, changePercent: 0.125, updatedAt: '2026-12-14' },
    esFutures: { symbol: 'ES', name: '标普期指', value: 6350, prevClose: 6450, changePercent: -0.0155, updatedAt: '2026-12-14' },
    nqFutures: { symbol: 'NQ', name: '纳指期指', value: 26520, prevClose: 26000, changePercent: 0.02, updatedAt: '2026-12-14' },
  },
};

describe('signals & category return engine', () => {
  it('computes weighted category return, projects with US futures, and triggers sell before 15:00', () => {
    const accounts: Account[] = [
      { id: 'a1', name: '支付宝', platformType: 'alipay', sortOrder: 1, createdAt: '' },
    ];
    // Holding 1: ¥10,000 value, -6% return => cost = 10000 / 0.94 = 10638.30
    // Holding 2: ¥10,000 value, -6% return => cost = 10638.30
    const cost1 = computeCostBasisFromReturn(10000, -6)!;
    const holdings: Holding[] = [
      {
        id: 'h1',
        accountId: 'a1',
        kind: 'otc_fund',
        name: '广发纳指联接A',
        code: '270042',
        benchmarkId: 'NDX',
        shares: 2000, // 2000 * 5.0 = 10000
        currency: 'CNY',
        costBasisCny: cost1,
        updatedAt: '',
      },
      {
        id: 'h2',
        accountId: 'a1',
        kind: 'etf',
        name: '国泰纳指ETF',
        code: '513100',
        assetId: 'ETF_CN_513100',
        benchmarkId: 'NDX',
        shares: 5000, // 5000 * 2.0 = 10000
        currency: 'CNY',
        costBasisCny: cost1,
        updatedAt: '',
      },
    ];
    const targets: TargetAllocation[] = [{ benchmarkId: 'NDX', targetPercent: 100 }];
    const summary = computePortfolioSummary(accounts, holdings, targets, mockFeed);

    const stats = computeCategoryReturnStats('NDX', summary.holdingValuations, mockFeed);
    expect(stats.returnPercent).toBeCloseTo(-6, 1);
    // With NQ futures +2%: projected value = 20000 * 1.02 = 20400 vs cost 21276.6 => -4.12% >= -5%
    expect(stats.projectedReturnPercent!).toBeGreaterThan(-5);

    const rules: TradeRule[] = [
      {
        id: 'r_sell',
        name: '纳指回血至 -5% 全部卖出',
        side: 'sell',
        metric: 'category_return',
        benchmarkId: 'NDX',
        operator: 'gte',
        threshold: -5,
        actionTag: 'all_sell',
        includeFutures: true,
        enabled: true,
        createdAt: '',
      },
      {
        id: 'r_vix',
        name: 'VIX ≥ 30 重仓买入',
        side: 'buy',
        metric: 'vix',
        operator: 'gte',
        threshold: 30,
        actionTag: 'heavy_buy',
        enabled: true,
        createdAt: '',
      },
    ];

    // Monday 13:30 (before 15:00 A-share close)
    const beforeClose = new Date(2026, 11, 14, 13, 30, 0);
    const signals = evaluateTradeRules(rules, summary, mockFeed, beforeClose);

    const sellSig = signals.find((s) => s.rule.id === 'r_sell')!;
    expect(sellSig.status).toBe('triggered');
    expect(sellSig.timingHint).toContain('15:00');

    const vixSig = signals.find((s) => s.rule.id === 'r_vix')!;
    expect(vixSig.status).toBe('triggered');
    expect(vixSig.detail).toContain('31.50');
  });
});
