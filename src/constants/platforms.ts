import type { AccountPlatformType, HoldingKind } from '../types/portfolio';

export type ProductChoice = 'otc_fund' | 'cn_etf' | 'us_etf' | 'cash';

export interface PlatformPreset {
  type: AccountPlatformType;
  label: string;
  subtitle: string;
  defaultAccountName: string;
  cashDefaultName: string;
  quickSubNames?: string[];
  recommendedProducts: ProductChoice[];
}

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    type: 'alipay',
    label: '支付宝',
    subtitle: '蚂蚁财富 · 场外基金 / 余额宝',
    defaultAccountName: '支付宝',
    cashDefaultName: '余额宝',
    recommendedProducts: ['otc_fund', 'cash'],
  },
  {
    type: 'jd_finance',
    label: '京东金融',
    subtitle: '场外基金 / 京东小金库',
    defaultAccountName: '京东金融',
    cashDefaultName: '京东小金库',
    recommendedProducts: ['otc_fund', 'cash'],
  },
  {
    type: 'webank',
    label: '微众银行',
    subtitle: '活期+ / 稳健理财 / 基金',
    defaultAccountName: '微众银行',
    cashDefaultName: '微众活期+',
    recommendedProducts: ['cash', 'otc_fund'],
  },
  {
    type: 'cn_broker',
    label: '国内券商 App',
    subtitle: 'A股场内 ETF / 证券资金',
    defaultAccountName: '国内证券账户',
    cashDefaultName: '证券可用资金',
    quickSubNames: ['华泰涨乐', '东方财富', '招商智远', '同花顺', '银河证券'],
    recommendedProducts: ['cn_etf', 'cash', 'otc_fund'],
  },
  {
    type: 'fund_company',
    label: '主流基金公司',
    subtitle: '天天基金 / 基金公司直销 App',
    defaultAccountName: '天天基金',
    cashDefaultName: '货币基金',
    quickSubNames: [
      '天天基金',
      '易方达e钱包',
      '华夏基金管家',
      '广发基金',
      '富国基金',
      '南方基金',
      '大成基金',
      '嘉实基金',
      '摩根基金',
      '博时基金',
      '招商基金',
      '万家基金',
      '建信基金',
      '华泰柏瑞基金',
      '宝盈基金',
      '天弘基金',
      '国泰基金',
      '汇添富基金',
    ],
    recommendedProducts: ['otc_fund', 'cash'],
  },
  {
    type: 'us_broker',
    label: '美股 / 海外券商',
    subtitle: 'VOO / QQQ / QTEC 等美股 ETF',
    defaultAccountName: '美股券商账户',
    cashDefaultName: '美元现金',
    quickSubNames: ['盈透证券', '富途牛牛', '老虎证券', '嘉信理财'],
    recommendedProducts: ['us_etf', 'cash'],
  },
];

export const PLATFORM_LABELS: Record<AccountPlatformType, string> = {
  alipay: '支付宝',
  jd_finance: '京东金融',
  webank: '微众银行',
  cn_broker: '国内券商 App',
  fund_company: '主流基金公司',
  us_broker: '美股 / 海外券商',
  other: '其他平台',
};

export const PRODUCT_CHOICE_META: Record<
  ProductChoice,
  { label: string; desc: string; kind: HoldingKind }
> = {
  otc_fund: {
    label: '场外指数基金',
    desc: '按 8 大核心指数自动估算净值',
    kind: 'otc_fund',
  },
  cn_etf: {
    label: 'A股场内 ETF',
    desc: '直取沪深场内 ETF 收盘价',
    kind: 'etf',
  },
  us_etf: {
    label: '美股场内 ETF',
    desc: 'VOO / SPY / QQQ / QTEC 等',
    kind: 'etf',
  },
  cash: {
    label: '现金 / 货币基金',
    desc: '余额宝 / 小金库 / 活期+ / 备用金',
    kind: 'cash',
  },
};
