import type {
  Account,
  AllocationTarget,
  Category,
  FxRate,
  ManualAsset,
  MarketPrice,
  NetWorthSnapshot,
  Trade,
  Transaction,
  UserSettings,
} from '../types/domain';

export interface UserDataset {
  settings: UserSettings;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  trades: Trade[];
  manualAssets: ManualAsset[];
  allocationTarget: AllocationTarget;
  snapshots: NetWorthSnapshot[];
  onboardingDismissed?: boolean;
}

export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: 'cat_food', name: '飲食', kind: 'expense', icon: '🍱', order: 1, archived: false },
  { id: 'cat_transport', name: '交通', kind: 'expense', icon: '🚇', order: 2, archived: false },
  { id: 'cat_housing', name: '居住', kind: 'expense', icon: '🏠', order: 3, archived: false },
  { id: 'cat_daily', name: '日用', kind: 'expense', icon: '🧴', order: 4, archived: false },
  { id: 'cat_fun', name: '娛樂', kind: 'expense', icon: '🎮', order: 5, archived: false },
  { id: 'cat_medical', name: '醫療', kind: 'expense', icon: '🏥', order: 6, archived: false },
  { id: 'cat_edu', name: '教育', kind: 'expense', icon: '📚', order: 7, archived: false },
  { id: 'cat_insurance', name: '保險', kind: 'expense', icon: '🛡️', order: 8, archived: false },
  { id: 'cat_other_exp', name: '其他', kind: 'expense', icon: '📦', order: 9, archived: false },
];

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  { id: 'cat_salary', name: '薪資', kind: 'income', icon: '💼', order: 1, archived: false },
  { id: 'cat_bonus', name: '獎金', kind: 'income', icon: '🎁', order: 2, archived: false },
  { id: 'cat_invest_inc', name: '投資收益', kind: 'income', icon: '📈', order: 3, archived: false },
  { id: 'cat_other_inc', name: '其他', kind: 'income', icon: '✨', order: 4, archived: false },
];

export const DEFAULT_CATEGORIES: Category[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];

export const DEFAULT_ALLOCATION_TARGET: AllocationTarget = {
  targets: {
    stock: 25,
    etf: 45,
    cash: 20,
    bond: 10,
    property: 0,
    other: 0,
  },
  driftThreshold: 5,
};

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(baseDate: string, deltaDays: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function createEmptyDataset(displayName = '使用者'): UserDataset {
  const now = new Date().toISOString();
  return {
    settings: {
      displayName,
      baseCurrency: 'TWD',
      colorConvention: 'tw',
      driftThresholdPp: 5,
      theme: 'system',
      createdAt: now,
      lastActiveAt: now,
      pdpaAcceptedAt: now,
    },
    accounts: [],
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    trades: [],
    manualAssets: [],
    allocationTarget: DEFAULT_ALLOCATION_TARGET,
    snapshots: [],
    onboardingDismissed: false,
  };
}

export const DEFAULT_MARKET_PRICES: Record<string, MarketPrice> = {
  '0050': {
    symbol: '0050',
    name: '元大台灣50',
    close: 196.5,
    priceDate: todayIsoDate(),
    source: 'TWSE OpenAPI (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
  '006208': {
    symbol: '006208',
    name: '富邦台50',
    close: 114.2,
    priceDate: todayIsoDate(),
    source: 'TWSE OpenAPI (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
  '2330': {
    symbol: '2330',
    name: '台積電',
    close: 1065,
    priceDate: todayIsoDate(),
    source: 'TWSE OpenAPI (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
  '00679B': {
    symbol: '00679B',
    name: '元大美債20年',
    close: 29.85,
    priceDate: todayIsoDate(),
    source: 'TPEx OpenAPI (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
};

export const DEFAULT_FX_RATES: Record<string, FxRate> = {
  USD_TWD: {
    pair: 'USD_TWD',
    rate: 32.45,
    rateDate: todayIsoDate(),
    source: '公開匯率參考 (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
  JPY_TWD: {
    pair: 'JPY_TWD',
    rate: 0.212,
    rateDate: todayIsoDate(),
    source: '公開匯率參考 (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
  EUR_TWD: {
    pair: 'EUR_TWD',
    rate: 34.15,
    rateDate: todayIsoDate(),
    source: '公開匯率參考 (示範資料)',
    fetchedAt: new Date().toISOString(),
  },
};

export function createSampleDataset(): UserDataset {
  const today = todayIsoDate();
  const thisMonth = today.slice(0, 7);
  const lastMonthDate = shiftIsoDate(`${thisMonth}-15`, -30);
  const lastMonth = lastMonthDate.slice(0, 7);
  const now = new Date().toISOString();

  const accounts: Account[] = [
    {
      id: 'acc_cash',
      name: '錢包現金',
      institution: '現金',
      type: 'cash',
      currency: 'TWD',
      openingBalance: 12000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
    {
      id: 'acc_bank',
      name: 'Richart 薪轉活存',
      institution: '台新銀行',
      type: 'checking',
      currency: 'TWD',
      openingBalance: 280000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
    {
      id: 'acc_usd',
      name: '美元外幣定存',
      institution: '玉山銀行',
      type: 'fx_deposit',
      currency: 'USD',
      openingBalance: 350000, // 3,500.00 USD in cents
      includeInNetWorth: true,
      horizon: 'mid',
      archived: false,
    },
    {
      id: 'acc_broker',
      name: '富邦證券交割戶',
      institution: '富邦證券',
      type: 'checking',
      currency: 'TWD',
      openingBalance: 65000,
      includeInNetWorth: true,
      horizon: 'long',
      archived: false,
    },
    {
      id: 'acc_card',
      name: 'CUBE 信用卡',
      institution: '國泰世華',
      type: 'credit_card',
      currency: 'TWD',
      openingBalance: -18500,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx_1',
      type: 'income',
      amount: 68000,
      currency: 'TWD',
      accountId: 'acc_bank',
      categoryId: 'cat_salary',
      date: `${thisMonth}-05`,
      note: '12月薪資入帳',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_2',
      type: 'expense',
      amount: 16500,
      currency: 'TWD',
      accountId: 'acc_bank',
      categoryId: 'cat_housing',
      date: `${thisMonth}-06`,
      note: '房租與水電',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_3',
      type: 'expense',
      amount: 1280,
      currency: 'TWD',
      accountId: 'acc_card',
      categoryId: 'cat_transport',
      date: `${thisMonth}-08`,
      note: 'TPASS 月票',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_4',
      type: 'expense',
      amount: 420,
      currency: 'TWD',
      accountId: 'acc_cash',
      categoryId: 'cat_food',
      date: today,
      note: '商業午餐與咖啡',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_5',
      type: 'expense',
      amount: 2450,
      currency: 'TWD',
      accountId: 'acc_card',
      categoryId: 'cat_daily',
      date: `${thisMonth}-10`,
      note: '生活日用品採買',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_6',
      type: 'transfer',
      amount: 5000,
      currency: 'TWD',
      accountId: 'acc_bank',
      toAccountId: 'acc_cash',
      date: `${thisMonth}-07`,
      note: 'ATM 領現',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx_prev_1',
      type: 'expense',
      amount: 24800,
      currency: 'TWD',
      accountId: 'acc_bank',
      categoryId: 'cat_housing',
      date: `${lastMonth}-15`,
      note: '上月生活費',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const trades: Trade[] = [
    {
      id: 'tr_1',
      accountId: 'acc_broker',
      symbol: '0050',
      name: '元大台灣50',
      market: 'TW',
      assetClass: 'etf',
      side: 'buy',
      quantity: 2000,
      price: 162,
      fee: 461,
      tax: 0,
      currency: 'TWD',
      date: shiftIsoDate(today, -365),
    },
    {
      id: 'tr_2',
      accountId: 'acc_broker',
      symbol: '0050',
      name: '元大台灣50',
      market: 'TW',
      assetClass: 'etf',
      side: 'cashDividend',
      quantity: 1,
      price: 6800,
      fee: 10,
      tax: 0,
      currency: 'TWD',
      date: shiftIsoDate(today, -150),
    },
    {
      id: 'tr_3',
      accountId: 'acc_broker',
      symbol: '2330',
      name: '台積電',
      market: 'TW',
      assetClass: 'stock',
      side: 'buy',
      quantity: 300,
      price: 890,
      fee: 380,
      tax: 0,
      currency: 'TWD',
      date: shiftIsoDate(today, -240),
    },
    {
      id: 'tr_4',
      accountId: 'acc_broker',
      symbol: '006208',
      name: '富邦台50',
      market: 'TW',
      assetClass: 'etf',
      side: 'buy',
      quantity: 1500,
      price: 98,
      fee: 209,
      tax: 0,
      currency: 'TWD',
      date: shiftIsoDate(today, -180),
    },
  ];

  const snapshots: NetWorthSnapshot[] = [
    {
      date: shiftIsoDate(today, -90),
      netWorth: 1120000,
      assets: 1140000,
      liabilities: 20000,
      byClass: { stock: 260000, etf: 440000, cash: 440000, bond: 0, property: 0, other: 0 },
    },
    {
      date: shiftIsoDate(today, -60),
      netWorth: 1185000,
      assets: 1205000,
      liabilities: 20000,
      byClass: { stock: 280000, etf: 470000, cash: 455000, bond: 0, property: 0, other: 0 },
    },
    {
      date: shiftIsoDate(today, -30),
      netWorth: 1242000,
      assets: 1261000,
      liabilities: 19000,
      byClass: { stock: 295000, etf: 505000, cash: 461000, bond: 0, property: 0, other: 0 },
    },
  ];

  return {
    settings: {
      displayName: '示範帳戶（本機隱私）',
      baseCurrency: 'TWD',
      colorConvention: 'tw',
      driftThresholdPp: 5,
      theme: 'system',
      lastUsedAccountId: 'acc_cash',
      createdAt: now,
      lastActiveAt: now,
      pdpaAcceptedAt: now,
    },
    accounts,
    categories: DEFAULT_CATEGORIES,
    transactions,
    trades,
    manualAssets: [],
    allocationTarget: DEFAULT_ALLOCATION_TARGET,
    snapshots,
    onboardingDismissed: true,
  };
}
