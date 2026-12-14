import { describe, expect, it } from 'vitest';
import type { PriceFeed } from '../../../types/market';
import { parseHoldingsFromText } from '../holdingParser';

const miniFeed: PriceFeed = {
  schemaVersion: 1,
  updatedAt: '2026-12-13T08:00:00Z',
  fxRates: {
    'USD/CNY': { rate: 7.2, prevRate: 7.2, changePercent: 0 },
    'HKD/CNY': { rate: 0.92, prevRate: 0.92, changePercent: 0 },
    'JPY/CNY': { rate: 0.048, prevRate: 0.048, changePercent: 0 },
  },
  benchmarks: {
    SPX: { id: 'SPX', name: '标普500', color: '#6172f3' },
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
      id: 'etf_159509',
      code: '159509',
      name: '景顺长城纳斯达克科技ETF',
      type: 'etf',
      venue: 'CN',
      benchmarkId: 'NDXT',
      currency: 'CNY',
      price: 1.5,
      prevClose: 1.48,
      changePercent: 0.0135,
      asOfDate: '2026-12-13',
    },
    {
      id: 'etf_voo',
      code: 'VOO',
      name: 'Vanguard S&P 500 ETF',
      type: 'etf',
      venue: 'US',
      benchmarkId: 'SPX',
      currency: 'USD',
      price: 550,
      prevClose: 545,
      changePercent: 0.0092,
      asOfDate: '2026-12-13',
    },
  ],
};

describe('OCR holdingParser', () => {
  it('parses Alipay multi-line OTC fund & cash holdings and ignores percentages/codes', () => {
    const sample = `
      支付宝 我的持仓
      2026-12-13 15:00
      博时标普500ETF联接A 050025
      金额 25,680.50 +1.25%
      余额宝 15,000.00
    `;
    const items = parseHoldingsFromText(sample, miniFeed);
    expect(items).toHaveLength(2);

    expect(items[0].detectedPlatform).toBe('支付宝');
    expect(items[0].code).toBe('050025');
    expect(items[0].suggestedKind).toBe('otc_fund');
    expect(items[0].suggestedBenchmarkId).toBe('SPX');
    expect(items[0].marketValue).toBeCloseTo(25680.5, 2);

    expect(items[1].suggestedKind).toBe('cash');
    expect(items[1].suggestedBenchmarkId).toBe('CASH');
    expect(items[1].marketValue).toBeCloseTo(15000, 2);
  });

  it('matches built-in CN & US ETFs by code and extracts shares', () => {
    const sample = `
      华泰证券 持仓
      159509 景顺纳指科技 12,000份
      VOO 20股 净值 550.00
    `;
    const items = parseHoldingsFromText(sample, miniFeed);
    expect(items).toHaveLength(2);
    expect(items[0].matchedAssetId).toBe('etf_159509');
    expect(items[0].shares).toBe(12000);
    expect(items[1].matchedAssetId).toBe('etf_voo');
    expect(items[1].shares).toBe(20);
  });

  it('recognizes newly added fund companies and A-share SPX/NDX ETF codes', () => {
    const sample = `
      南方基金 持仓明细
      159655 华夏标普ETF 金额 10,000.00
      159659 招商纳斯达克100ETF 金额 8,500.00
    `;
    const items = parseHoldingsFromText(sample, miniFeed);
    expect(items).toHaveLength(2);
    expect(items[0].detectedPlatform).toBe('南方基金');
    expect(items[0].suggestedBenchmarkId).toBe('SPX');
    expect(items[1].suggestedBenchmarkId).toBe('NDX');
  });
});
