import { describe, expect, it } from 'vitest';
import type { PriceFeed } from '../../types/market';
import type { DcaPlan, Holding } from '../../types/portfolio';
import {
  executeDueDcaPlans,
  getDueExecutionDates,
  summarizeDcaExecutions,
} from '../dca';

const mockFeed: PriceFeed = {
  schemaVersion: 1,
  updatedAt: '2026-12-13T08:00:00Z',
  fxRates: {
    'USD/CNY': { rate: 7.2, prevRate: 7.2, changePercent: 0 },
    'HKD/CNY': { rate: 0.92, prevRate: 0.92, changePercent: 0 },
    'JPY/CNY': { rate: 0.048, prevRate: 0.048, changePercent: 0 },
  },
  benchmarks: {
    SPX: { id: 'SPX', name: '标普500', indexAssetId: 'idx_spx', defaultFxPair: 'USD/CNY', color: '#6172f3' },
    NDX: { id: 'NDX', name: '纳指100', color: '#8b5cf6' },
    NDXT: { id: 'NDXT', name: '纳斯达克科技', color: '#06b6d4' },
    N225: { id: 'N225', name: '日经225', color: '#f97316' },
    CSI300: { id: 'CSI300', name: '沪深300', color: '#ef4444' },
    CSI500: { id: 'CSI500', name: '中证500', color: '#ec4899' },
    HSTECH: { id: 'HSTECH', name: '恒生科技', color: '#14b8a6' },
    GOLD: { id: 'GOLD', name: '黄金', color: '#eab308' },
    CASH: { id: 'CASH', name: '现金/货基', color: '#64748b' },
  },
  assets: [
    {
      id: 'idx_spx',
      code: '^GSPC',
      name: '标普500指数',
      type: 'index',
      venue: 'US',
      benchmarkId: 'SPX',
      currency: 'USD',
      price: 6000,
      prevClose: 6000,
      changePercent: 0,
      asOfDate: '2026-12-11',
    },
  ],
};

describe('DCA local catch-up engine', () => {
  it('skips weekends for workday plans and catches up multiple missed days', () => {
    const plan: DcaPlan = {
      id: 'dca_1',
      targetHoldingId: 'h_spx',
      sourceCashHoldingId: 'h_cash',
      amountCny: 120,
      frequency: 'workdays',
      startDate: '2026-12-10', // Thursday
      enabled: true,
      createdAt: '2026-12-10T00:00:00Z',
    };

    // 2026-12-10 (Thu), 12-11 (Fri), 12-12 (Sat - skip), 12-13 (Sun - skip), 12-14 (Mon)
    const dates = getDueExecutionDates(plan, '2026-12-14', new Set());
    expect(dates).toEqual(['2026-12-10', '2026-12-11', '2026-12-14']);
  });

  it('adds target shares, deducts cash holding, and stays idempotent on re-run', () => {
    const holdings: Holding[] = [
      {
        id: 'h_spx',
        accountId: 'a1',
        kind: 'otc_fund',
        name: '南方标普500',
        benchmarkId: 'SPX',
        shares: 1000,
        currency: 'CNY',
        otcAnchor: {
          benchmarkId: 'SPX',
          fxAffected: true,
          fxPair: 'USD/CNY',
          anchorNav: 2.0,
          anchorBenchmarkPrice: 6000,
          anchorFxRate: 7.2,
          anchoredAt: '2026-12-10T00:00:00Z',
        },
        updatedAt: '2026-12-10T00:00:00Z',
      },
      {
        id: 'h_cash',
        accountId: 'a1',
        kind: 'cash',
        name: '余额宝',
        benchmarkId: 'CASH',
        shares: 1000,
        currency: 'CNY',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ];

    const plans: DcaPlan[] = [
      {
        id: 'dca_spx',
        targetHoldingId: 'h_spx',
        sourceCashHoldingId: 'h_cash',
        amountCny: 120,
        frequency: 'workdays',
        startDate: '2026-12-10', // Thu
        enabled: true,
        createdAt: '2026-12-10T00:00:00Z',
      },
    ];

    // Thu 12-10 & Fri 12-11 => 2 executions of 120 CNY at NAV 2.0 => +60 shares each (+120 shares total), cash -240
    const res1 = executeDueDcaPlans(plans, holdings, [], mockFeed, '2026-12-11');
    expect(res1.newExecutions).toHaveLength(2);

    const updatedSpx = res1.updatedHoldings.find((h) => h.id === 'h_spx')!;
    const updatedCash = res1.updatedHoldings.find((h) => h.id === 'h_cash')!;
    expect(updatedSpx.shares).toBeCloseTo(1120, 4);
    expect(updatedCash.shares).toBeCloseTo(760, 4);
    expect(res1.updatedPlans[0].lastExecutedDate).toBe('2026-12-11');

    // Re-running on same day must be strictly idempotent
    const res2 = executeDueDcaPlans(
      res1.updatedPlans,
      res1.updatedHoldings,
      res1.newExecutions,
      mockFeed,
      '2026-12-11'
    );
    expect(res2.newExecutions).toHaveLength(0);

    // Analytics summary separates DCA contribution cleanly
    const summary = summarizeDcaExecutions(res1.newExecutions);
    expect(summary.totalDcaAmountCny).toBe(240);
    expect(summary.byBenchmark.SPX).toBe(240);
    expect(summary.cumulativeOnDate('2026-12-10')).toBe(120);
    expect(summary.cumulativeOnDate('2026-12-11')).toBe(240);
  });

  it('supports monthly DCA plans and clamps 31st to end-of-month in short months', () => {
    const plan: DcaPlan = {
      id: 'dca_monthly',
      targetHoldingId: 'h_spx',
      amountCny: 2000,
      frequency: 'monthly',
      dayOfMonth: 31,
      startDate: '2026-01-01',
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const dates = getDueExecutionDates(plan, '2026-04-30', new Set());
    expect(dates).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });
});
