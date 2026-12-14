import type { BenchmarkId, MarketAsset, PriceFeed } from '../../types/market';
import type { HoldingKind } from '../../types/portfolio';
import type { ParsedHolding } from '../../types/ocr';

const PLATFORM_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /支付宝|蚂蚁财富|余额宝/i, label: '支付宝' },
  { pattern: /天天基金/i, label: '天天基金' },
  { pattern: /京东金融|京东小金库/i, label: '京东金融' },
  { pattern: /微众银行|活期\+|微众/i, label: '微众银行' },
  { pattern: /招商银行|朝朝宝|招行/i, label: '招商银行' },
  { pattern: /华泰|涨乐财富通/i, label: '华泰证券' },
  { pattern: /东方财富/i, label: '东方财富' },
  { pattern: /同花顺/i, label: '同花顺' },
  { pattern: /盈透|IBKR|Interactive\s*Brokers/i, label: '盈透证券' },
  { pattern: /富途|富途牛牛|Moomoo/i, label: '富途证券' },
  { pattern: /老虎证券|Tiger/i, label: '老虎证券' },
  { pattern: /雪盈|雪球基金/i, label: '雪球基金' },
  { pattern: /易方达/i, label: '易方达e钱包' },
  { pattern: /华夏基金/i, label: '华夏基金管家' },
  { pattern: /广发基金/i, label: '广发基金' },
  { pattern: /富国基金/i, label: '富国基金' },
  { pattern: /南方基金/i, label: '南方基金' },
  { pattern: /大成基金/i, label: '大成基金' },
  { pattern: /嘉实基金/i, label: '嘉实基金' },
  { pattern: /摩根基金|上投摩根/i, label: '摩根基金' },
  { pattern: /博时基金/i, label: '博时基金' },
  { pattern: /招商基金/i, label: '招商基金' },
  { pattern: /万家基金/i, label: '万家基金' },
  { pattern: /建信基金/i, label: '建信基金' },
  { pattern: /华泰柏瑞|华泰伯瑞/i, label: '华泰柏瑞基金' },
  { pattern: /宝盈基金/i, label: '宝盈基金' },
  { pattern: /天弘基金/i, label: '天弘基金' },
  { pattern: /国泰基金/i, label: '国泰基金' },
  { pattern: /汇添富/i, label: '汇添富基金' },
];

const BENCHMARK_KEYWORDS: Array<{ benchmarkId: BenchmarkId; pattern: RegExp }> = [
  { benchmarkId: 'NDXT', pattern: /纳指科技|纳斯达克科技|NDXT|159509|QTEC/i },
  {
    benchmarkId: 'NDX',
    pattern:
      /纳指|纳斯达克|NASDAQ|NDX|QQQ|513100|159941|513300|159632|159659|159660|159501|159513|513110|513390|513870|159696/i,
  },
  {
    benchmarkId: 'SPX',
    pattern: /标普|S&P\s*500|SP500|SPX|VOO|SPY|IVV|SPLG|513500|159612|513650|159655/i,
  },
  { benchmarkId: 'N225', pattern: /日经|日本|东证|NIKKEI|N225|513520|513000|159866/i },
  { benchmarkId: 'HSTECH', pattern: /恒生科技|恒科|港股科技|HSTECH|513130|513180|159740/i },
  { benchmarkId: 'CSI300', pattern: /沪深\s*300|300ETF|300指数|CSI300|510300|159919/i },
  { benchmarkId: 'CSI500', pattern: /中证\s*500|500ETF|CSI500|510500|159922/i },
  { benchmarkId: 'GOLD', pattern: /黄金|金ETF|积存金|金条|GOLD|518880|159934|159937/i },
  { benchmarkId: 'CASH', pattern: /余额宝|零钱通|活期|货币|现金|朝朝宝|货基|小金库|CASH/i },
];

const NOISE_LINE_PATTERN =
  /^(总资产|昨日收益|持有收益|累计收益|收益率|持仓收益|金额\/昨日|名称|最新净值|估值|涨跌幅|当日盈亏|我的持仓|基金|股票|全部|排序|刷新|明细|交易记录|\d{2}:\d{2}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2})$/i;

export function detectPlatformFromText(text: string): string | undefined {
  for (const item of PLATFORM_PATTERNS) {
    if (item.pattern.test(text)) {
      return item.label;
    }
  }
  return undefined;
}

export function inferBenchmarkFromText(text: string): BenchmarkId | undefined {
  for (const item of BENCHMARK_KEYWORDS) {
    if (item.pattern.test(text)) {
      return item.benchmarkId;
    }
  }
  return undefined;
}

function normalizeNumberString(raw: string): number {
  const cleaned = raw.replace(/[,，\s¥￥$]/g, '');
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : NaN;
}

function findMatchingAsset(
  line: string,
  code: string | undefined,
  assets: MarketAsset[]
): MarketAsset | undefined {
  const etfs = assets.filter((a) => a.type === 'etf');
  if (code) {
    const exact = etfs.find((a) => a.code.toUpperCase() === code.toUpperCase());
    if (exact) return exact;
  }

  const upper = line.toUpperCase();
  // Match US tickers with word boundaries
  for (const asset of etfs) {
    if (/^[A-Z]{2,5}$/.test(asset.code)) {
      const re = new RegExp(`\\b${asset.code}\\b`, 'i');
      if (re.test(upper)) return asset;
    } else if (upper.includes(asset.code)) {
      return asset;
    }
  }

  // Match by normalized asset name
  const compact = line.replace(/\s+/g, '').toLowerCase();
  for (const asset of etfs) {
    const assetName = asset.name.replace(/\s+/g, '').toLowerCase();
    if (assetName.length >= 4 && compact.includes(assetName)) {
      return asset;
    }
  }

  return undefined;
}

function extractNumbersFromChunk(chunk: string): {
  marketValue?: number;
  shares?: number;
  unitPrice?: number;
} {
  // Strip dates, percentages, and 6-digit fund/stock codes so they aren't mistaken for amounts
  const sanitized = chunk
    .replace(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ')
    .replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ')
    .replace(/[+-]?\d+(\.\d+)?\s*%/g, ' ');

  let marketValue: number | undefined;
  let shares: number | undefined;
  let unitPrice: number | undefined;

  // Explicit labeled matches first
  const valueMatch = sanitized.match(
    /(?:金额|市值|持有金额|持仓金额|资产|估值)[：:\s]*[¥￥$]?\s*([\d,，]+(?:\.\d{1,2})?)/
  );
  if (valueMatch) {
    const v = normalizeNumberString(valueMatch[1]);
    if (v > 0) marketValue = v;
  }

  const sharesMatch = sanitized.match(
    /(?:份额|持有份额|持仓|数量|股数)[：:\s]*([\d,，]+(?:\.\d{1,4})?)\s*(?:份|股)?|([\d,，]+(?:\.\d{1,4})?)\s*(?:份|股)/
  );
  if (sharesMatch) {
    const v = normalizeNumberString(sharesMatch[1] ?? sharesMatch[2]);
    if (v > 0) shares = v;
  }

  const navMatch = sanitized.match(
    /(?:净值|现价|单价|最新价)[：:\s]*([\d,，]+(?:\.\d{1,4})?)/
  );
  if (navMatch) {
    const v = normalizeNumberString(navMatch[1]);
    if (v > 0) unitPrice = v;
  }

  // Fallback: extract standalone currency / decimal numbers
  if (marketValue === undefined) {
    const currencyMatch = sanitized.match(/[¥￥$]\s*([\d,，]+(?:\.\d{1,2})?)/);
    if (currencyMatch) {
      const v = normalizeNumberString(currencyMatch[1]);
      if (v > 0) marketValue = v;
    }
  }

  if (marketValue === undefined) {
    const candidates: number[] = [];
    const regex = /(?<![A-Za-z0-9.])([\d,，]+(?:\.\d{1,4})?)(?![A-Za-z0-9.])/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(sanitized)) !== null) {
      const raw = m[1];
      // Skip 6-digit integer codes like 159509 / 513500 / 050025
      if (/^\d{6}$/.test(raw)) continue;
      const num = normalizeNumberString(raw);
      if (!Number.isFinite(num) || num <= 0) continue;
      // Ignore small index numbers like 300 / 500 / 100 / 225 if they are part of index names
      if (
        (num === 100 || num === 225 || num === 300 || num === 500) &&
        !raw.includes('.') &&
        !raw.includes(',')
      ) {
        continue;
      }
      candidates.push(num);
    }

    if (candidates.length > 0) {
      // In portfolio screenshots, the largest positive amount in a holding block is usually market value
      const sorted = [...candidates].sort((a, b) => b - a);
      const top = sorted[0];
      if (top >= 10) {
        marketValue = top;
      } else if (unitPrice === undefined) {
        unitPrice = top;
      }
    }
  }

  return { marketValue, shares, unitPrice };
}

function extractHoldingName(line: string, code?: string): string {
  let cleaned = line
    .replace(/[¥￥$]\s*[\d,，]+(?:\.\d+)?/g, ' ')
    .replace(/[+-]?\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/(?:金额|市值|份额|净值|现价|收益)[：:\s]*[\d,，.+-]+/g, ' ')
    .replace(/\b\d{6}\b/g, ' ')
    .replace(/[\d,，]+\.\d{2,4}/g, ' ')
    .replace(/[()（）【】[\]|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned && code) {
    cleaned = code;
  }
  return cleaned.slice(0, 36);
}

function isLikelyHoldingHeader(line: string, assets: MarketAsset[]): boolean {
  if (line.length < 2) return false;
  if (NOISE_LINE_PATTERN.test(line.trim())) return false;
  const codeMatch = line.match(/\b(\d{6})\b/);
  if (codeMatch) return true;
  if (findMatchingAsset(line, undefined, assets)) return true;
  if (inferBenchmarkFromText(line)) return true;
  if (/(ETF|联接|指数|基金|LOF|QDII|混合|债券|货币|余额宝|零钱通)/i.test(line)) {
    return true;
  }
  return false;
}

/**
 * Pure parser converting raw OCR text from Chinese/US broker & fund screenshots
 * into normalized ParsedHolding[] items.
 */
export function parseHoldingsFromText(
  rawText: string,
  feed?: PriceFeed
): ParsedHolding[] {
  const assets = feed?.assets ?? [];
  const detectedPlatform = detectPlatformFromText(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0 && !NOISE_LINE_PATTERN.test(l));

  const results: ParsedHolding[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!isLikelyHoldingHeader(line, assets)) continue;

    // Look ahead up to 2 lines if numbers appear on the next line(s) (common in Alipay / Tiantian mobile layouts)
    let chunk = line;
    let consumedExtra = 0;
    const initialNums = extractNumbersFromChunk(line);
    if (initialNums.marketValue === undefined && initialNums.shares === undefined) {
      for (let offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
        const nextLine = lines[i + offset];
        if (isLikelyHoldingHeader(nextLine, assets)) break;
        chunk += ' ' + nextLine;
        consumedExtra = offset;
        const nextNums = extractNumbersFromChunk(chunk);
        if (nextNums.marketValue !== undefined || nextNums.shares !== undefined) {
          break;
        }
      }
    }

    const codeMatch = chunk.match(/\b(\d{6})\b/);
    const tickerMatch = chunk.match(/\b(VOO|SPY|IVV|SPLG|QQQ|QQQM|QTEC)\b/i);
    const code = codeMatch?.[1] ?? tickerMatch?.[1]?.toUpperCase();

    const matchedAsset = findMatchingAsset(chunk, code, assets);
    const inferredBenchmark =
      matchedAsset?.benchmarkId ?? inferBenchmarkFromText(chunk);

    const nums = extractNumbersFromChunk(chunk);
    const name =
      matchedAsset?.name ??
      extractHoldingName(line, code) ??
      (code ? `基金 ${code}` : '未命名持仓');

    if (!name || name.length < 2) continue;

    let suggestedKind: HoldingKind = 'otc_fund';
    if (matchedAsset) {
      suggestedKind = 'etf';
    } else if (inferredBenchmark === 'CASH') {
      suggestedKind = 'cash';
    } else if (/ETF/i.test(chunk) && !/联接/i.test(chunk)) {
      suggestedKind = 'etf';
    }

    // Skip lines that look like generic titles without any amount/shares AND without an exact asset match
    if (
      nums.marketValue === undefined &&
      nums.shares === undefined &&
      !matchedAsset &&
      !code
    ) {
      continue;
    }

    let confidence = 0.45;
    if (matchedAsset) confidence += 0.25;
    else if (inferredBenchmark) confidence += 0.15;
    if (code) confidence += 0.1;
    if (nums.marketValue !== undefined || nums.shares !== undefined) {
      confidence += 0.18;
    }
    confidence = Math.min(0.98, Number(confidence.toFixed(2)));

    const dedupeKey = `${matchedAsset?.id ?? code ?? name.toLowerCase()}-${nums.marketValue ?? 0}-${nums.shares ?? 0}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    results.push({
      rawText: chunk,
      detectedPlatform,
      name,
      code: matchedAsset?.code ?? code,
      suggestedKind,
      suggestedBenchmarkId: inferredBenchmark,
      matchedAssetId: matchedAsset?.id,
      shares: nums.shares,
      marketValue: nums.marketValue,
      unitPrice: nums.unitPrice,
      confidence,
    });

    i += consumedExtra;
  }

  return results;
}
