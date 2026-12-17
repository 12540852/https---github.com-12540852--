export type CurrencyCode = 'TWD' | 'USD' | 'JPY' | 'EUR';

export type AccountType =
  | 'cash'
  | 'checking'
  | 'savings'
  | 'fx_deposit'
  | 'stock'
  | 'etf'
  | 'fund'
  | 'insurance'
  | 'property'
  | 'other_asset'
  | 'credit_card'
  | 'loan'
  | 'mortgage'
  | 'other_liability';

export type Horizon = 'short' | 'mid' | 'long';

export type AllocationCategory = 'stock' | 'etf' | 'cash' | 'bond' | 'property' | 'other';

export interface UserSettings {
  displayName: string;
  baseCurrency: CurrencyCode;
  colorConvention: 'tw' | 'intl'; // tw: red up / green down; intl: green up / red down
  driftThresholdPp: number; // default 5 percentage points
  theme: 'system' | 'light' | 'dark';
  pdpaAcceptedAt?: string;
  lastUsedAccountId?: string;
  createdAt: string;
  lastActiveAt: string;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalance: number; // integer minor unit
  includeInNetWorth: boolean;
  horizon: Horizon;
  archived: boolean;
}

export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  order: number;
  archived: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer' | 'adjust';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // integer minor unit (positive for expense/income/transfer; signed for adjust)
  currency: CurrencyCode;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  date: string; // YYYY-MM-DD
  note?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export type TradeSide = 'buy' | 'sell' | 'cashDividend' | 'stockDividend' | 'split';
export type MarketCode = 'TW' | 'US';

export interface Trade {
  id: string;
  accountId: string;
  symbol: string;
  name?: string;
  market: MarketCode;
  assetClass?: AllocationCategory;
  side: TradeSide;
  quantity: number; // shares (for split: ratio e.g. 2 means 1-for-2 split -> 2x shares; for stockDividend: bonus shares received)
  price: number; // price per share in account/market currency (or TWD)
  fee: number; // integer minor unit
  tax: number; // integer minor unit
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface ManualAsset {
  id: string;
  type: 'property' | 'insurance' | 'other';
  name: string;
  value: number; // integer minor unit
  currency: CurrencyCode;
  valuedAt: string; // YYYY-MM-DD
  assetClass: AllocationCategory;
  horizon: Horizon;
}

export interface AllocationTarget {
  targets: Record<AllocationCategory, number>; // percentages summing to 100
  driftThreshold: number; // percentage points, default 5
}

export interface NetWorthSnapshot {
  date: string; // YYYY-MM-DD
  netWorth: number; // TWD integer
  assets: number; // TWD integer
  liabilities: number; // TWD integer
  byClass: Record<AllocationCategory, number>;
}

export interface MarketPrice {
  symbol: string;
  name: string;
  close: number;
  priceDate: string; // YYYY-MM-DD
  source: string;
  fetchedAt: string;
}

export interface FxRate {
  pair: string; // e.g. USD_TWD
  rate: number;
  rateDate: string; // YYYY-MM-DD
  source: string;
  fetchedAt: string;
}
