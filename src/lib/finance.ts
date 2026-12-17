import type {
  Account,
  AccountType,
  AllocationCategory,
  AllocationTarget,
  Category,
  FxRate,
  ManualAsset,
  MarketPrice,
  Trade,
  Transaction,
} from '../types/domain';
import { convertToTwd } from './money';
import { calculatePortfolio } from './portfolio';

export const LIABILITY_ACCOUNT_TYPES = new Set<AccountType>([
  'credit_card',
  'loan',
  'mortgage',
  'other_liability',
]);

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: '現金',
  checking: '活存',
  savings: '定存',
  fx_deposit: '外幣存款',
  stock: '股票帳戶',
  etf: 'ETF 帳戶',
  fund: '基金',
  insurance: '儲蓄型保險',
  property: '不動產',
  other_asset: '其他資產',
  credit_card: '信用卡',
  loan: '信用貸款',
  mortgage: '房貸',
  other_liability: '其他負債',
};

export const ALLOCATION_LABELS: Record<AllocationCategory, string> = {
  stock: '個股',
  etf: 'ETF',
  cash: '現金與存款',
  bond: '債券',
  property: '不動產',
  other: '其他資產',
};

export function isLiabilityAccount(type: AccountType): boolean {
  return LIABILITY_ACCOUNT_TYPES.has(type);
}

export function accountTypeToAllocationClass(type: AccountType): AllocationCategory {
  switch (type) {
    case 'cash':
    case 'checking':
    case 'savings':
    case 'fx_deposit':
      return 'cash';
    case 'stock':
      return 'stock';
    case 'etf':
      return 'etf';
    case 'property':
      return 'property';
    case 'fund':
    case 'insurance':
    case 'other_asset':
    default:
      return 'other';
  }
}

/**
 * Compute account balance in its native currency minor units:
 * openingBalance + sum(account transactions).
 * Transfers add to toAccountId and subtract from accountId.
 */
export function calculateAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = acc.openingBalance;
  }

  for (const tx of transactions) {
    if (tx.type === 'income') {
      balances[tx.accountId] = (balances[tx.accountId] ?? 0) + tx.amount;
    } else if (tx.type === 'expense') {
      balances[tx.accountId] = (balances[tx.accountId] ?? 0) - tx.amount;
    } else if (tx.type === 'adjust') {
      balances[tx.accountId] = (balances[tx.accountId] ?? 0) + tx.amount;
    } else if (tx.type === 'transfer') {
      balances[tx.accountId] = (balances[tx.accountId] ?? 0) - tx.amount;
      if (tx.toAccountId) {
        balances[tx.toAccountId] = (balances[tx.toAccountId] ?? 0) + tx.amount;
      }
    }
  }

  return balances;
}

export interface NetWorthResult {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  byClass: Record<AllocationCategory, number>;
  byAccountType: Partial<Record<AccountType, number>>;
  fxRatesUsed: Array<{ pair: string; rate: number; rateDate?: string; missing: boolean }>;
}

/**
 * Compute total assets, liabilities, net worth and allocation breakdown in TWD (F2).
 */
export function calculateNetWorth(params: {
  accounts: Account[];
  transactions: Transaction[];
  trades: Trade[];
  manualAssets: ManualAsset[];
  marketPrices: Record<string, MarketPrice>;
  fxRates: Record<string, FxRate>;
  asOfDate: string;
}): NetWorthResult {
  const { accounts, transactions, trades, manualAssets, marketPrices, fxRates, asOfDate } = params;
  const balances = calculateAccountBalances(accounts, transactions);
  const portfolio = calculatePortfolio(trades, marketPrices, fxRates, asOfDate);

  const byClass: Record<AllocationCategory, number> = {
    stock: 0,
    etf: 0,
    cash: 0,
    bond: 0,
    property: 0,
    other: 0,
  };
  const byAccountType: Partial<Record<AccountType, number>> = {};
  const fxUsedMap = new Map<string, { pair: string; rate: number; rateDate?: string; missing: boolean }>();

  let totalAssets = 0;
  let totalLiabilities = 0;

  for (const acc of accounts) {
    if (acc.archived || !acc.includeInNetWorth) continue;
    const rawBal = balances[acc.id] ?? acc.openingBalance;
    const conv = convertToTwd(rawBal, acc.currency, fxRates);
    if (acc.currency !== 'TWD') {
      fxUsedMap.set(`${acc.currency}_TWD`, {
        pair: `${acc.currency}_TWD`,
        rate: conv.rate ?? 1,
        rateDate: conv.rateDate,
        missing: conv.missingRate,
      });
    }

    if (isLiabilityAccount(acc.type)) {
      const liabAmount = Math.abs(conv.twd);
      totalLiabilities += liabAmount;
      byAccountType[acc.type] = (byAccountType[acc.type] ?? 0) + liabAmount;
    } else {
      totalAssets += conv.twd;
      byAccountType[acc.type] = (byAccountType[acc.type] ?? 0) + conv.twd;
      const cls = accountTypeToAllocationClass(acc.type);
      byClass[cls] += conv.twd;
    }
  }

  // Add portfolio market value (calculated directly from trades + quotes)
  for (const h of portfolio.holdings) {
    if (h.marketValue <= 0) continue;
    totalAssets += h.marketValue;
    const cls: AllocationCategory = h.assetClass === 'etf' ? 'etf' : 'stock';
    byClass[cls] += h.marketValue;
    const t: AccountType = cls === 'etf' ? 'etf' : 'stock';
    byAccountType[t] = (byAccountType[t] ?? 0) + h.marketValue;
  }

  // Add manual assets (property, insurance, other)
  for (const asset of manualAssets) {
    const conv = convertToTwd(asset.value, asset.currency, fxRates);
    totalAssets += conv.twd;
    byClass[asset.assetClass] += conv.twd;
    const mappedType: AccountType =
      asset.type === 'property' ? 'property' : asset.type === 'insurance' ? 'insurance' : 'other_asset';
    byAccountType[mappedType] = (byAccountType[mappedType] ?? 0) + conv.twd;
  }

  return {
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
    byClass,
    byAccountType,
    fxRatesUsed: Array.from(fxUsedMap.values()),
  };
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  amount: number;
  ratio: number;
}

export interface MonthlyReport {
  month: string; // YYYY-MM
  income: number;
  expense: number;
  balance: number;
  prevMonthExpense: number;
  expenseChangeAmount: number;
  expenseChangeRate: number | null;
  expenseByCategory: CategoryBreakdownItem[];
}

/**
 * Compute monthly income/expense report (F1).
 * Transfers and balance adjustments are strictly excluded from income & expense.
 */
export function calculateMonthlyReport(
  transactions: Transaction[],
  categories: Category[],
  month: string,
  fxRates: Record<string, FxRate>
): MonthlyReport {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const [y, m] = month.split('-').map(Number);
  const prevDate = new Date(Date.UTC(y, m - 2, 1));
  const prevMonth = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;

  let income = 0;
  let expense = 0;
  let prevMonthExpense = 0;
  const expByCat = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === 'transfer' || tx.type === 'adjust') continue;
    const txMonth = tx.date.slice(0, 7);
    const amountTwd = convertToTwd(tx.amount, tx.currency, fxRates).twd;

    if (txMonth === month) {
      if (tx.type === 'income') {
        income += amountTwd;
      } else if (tx.type === 'expense') {
        expense += amountTwd;
        const cid = tx.categoryId || 'other_expense';
        expByCat.set(cid, (expByCat.get(cid) ?? 0) + amountTwd);
      }
    } else if (txMonth === prevMonth && tx.type === 'expense') {
      prevMonthExpense += amountTwd;
    }
  }

  const expenseByCategory: CategoryBreakdownItem[] = Array.from(expByCat.entries())
    .map(([categoryId, amount]) => ({
      categoryId,
      categoryName: catMap.get(categoryId)?.name || '未分類',
      amount,
      ratio: expense > 0 ? amount / expense : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const expenseChangeAmount = expense - prevMonthExpense;
  const expenseChangeRate = prevMonthExpense > 0 ? expenseChangeAmount / prevMonthExpense : null;

  return {
    month,
    income,
    expense,
    balance: income - expense,
    prevMonthExpense,
    expenseChangeAmount,
    expenseChangeRate,
    expenseByCategory,
  };
}

export interface AllocationRow {
  category: AllocationCategory;
  label: string;
  actualAmount: number;
  actualPercent: number; // 0..100
  targetPercent: number; // 0..100
  driftPp: number; // actualPercent - targetPercent
  rebalanceAmount: number; // positive = buy/add, negative = sell/reduce (in TWD)
  isOverThreshold: boolean;
}

export interface AllocationReport {
  totalGrossAssets: number;
  rows: AllocationRow[];
  hasDriftAlert: boolean;
  maxAbsDriftPp: number;
  isValidTargetSum: boolean;
}

export function validateAllocationTargets(targets: Record<AllocationCategory, number>): boolean {
  const sum = Object.values(targets).reduce((acc, v) => acc + v, 0);
  return Math.abs(sum - 100) < 0.001;
}

/**
 * Compute asset allocation actual vs target & rebalancing dollar amounts (F4).
 * Calculates amounts only — never recommends specific securities (Non-goal / N3).
 */
export function calculateAllocation(
  byClass: Record<AllocationCategory, number>,
  allocationTarget: AllocationTarget
): AllocationReport {
  const totalGrossAssets = Object.values(byClass).reduce((s, v) => s + Math.max(0, v), 0);
  const categories: AllocationCategory[] = ['stock', 'etf', 'cash', 'bond', 'property', 'other'];

  const rows: AllocationRow[] = categories.map((category) => {
    const actualAmount = Math.max(0, byClass[category] ?? 0);
    const actualPercent = totalGrossAssets > 0 ? (actualAmount / totalGrossAssets) * 100 : 0;
    const targetPercent = allocationTarget.targets[category] ?? 0;
    const driftPp = actualPercent - targetPercent;
    const desiredAmount = Math.round((totalGrossAssets * targetPercent) / 100);
    const rebalanceAmount = desiredAmount - actualAmount;
    const isOverThreshold = Math.abs(driftPp) >= allocationTarget.driftThreshold;

    return {
      category,
      label: ALLOCATION_LABELS[category],
      actualAmount,
      actualPercent,
      targetPercent,
      driftPp,
      rebalanceAmount,
      isOverThreshold,
    };
  });

  const maxAbsDriftPp = rows.reduce((max, r) => Math.max(max, Math.abs(r.driftPp)), 0);

  return {
    totalGrossAssets,
    rows,
    hasDriftAlert: rows.some((r) => r.isOverThreshold),
    maxAbsDriftPp,
    isValidTargetSum: validateAllocationTargets(allocationTarget.targets),
  };
}
