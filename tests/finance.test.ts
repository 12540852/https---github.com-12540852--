import { describe, expect, it } from 'vitest';
import {
  calculateAccountBalances,
  calculateAllocation,
  calculateMonthlyReport,
  calculateNetWorth,
  validateAllocationTargets,
} from '../src/lib/finance';
import type { Account, Category, FxRate, MarketPrice, Trade, Transaction } from '../src/types/domain';

describe('Finance, Accounts, Allocation & Monthly Report Engine (F1-F4)', () => {
  const categories: Category[] = [
    { id: 'food', name: '飲食', kind: 'expense', icon: 'utensils', order: 1, archived: false },
    { id: 'salary', name: '薪資', kind: 'income', icon: 'wallet', order: 1, archived: false },
  ];

  const accounts: Account[] = [
    {
      id: 'cash',
      name: '錢包現金',
      institution: '現金',
      type: 'cash',
      currency: 'TWD',
      openingBalance: 5000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
    {
      id: 'bank',
      name: '台新活存',
      institution: '台新銀行',
      type: 'checking',
      currency: 'TWD',
      openingBalance: 100000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
    {
      id: 'card',
      name: '信用卡應繳',
      institution: '國泰世華',
      type: 'credit_card',
      currency: 'TWD',
      openingBalance: -10000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    },
  ];

  it('excludes transfers and balance adjustments from monthly income/expense while updating account balances (F1)', () => {
    const txs: Transaction[] = [
      {
        id: 'tx1',
        type: 'income',
        amount: 50000,
        currency: 'TWD',
        accountId: 'bank',
        categoryId: 'salary',
        date: '2026-12-05',
        createdAt: '2026-12-05T09:00:00Z',
        updatedAt: '2026-12-05T09:00:00Z',
      },
      {
        id: 'tx2',
        type: 'expense',
        amount: 1200,
        currency: 'TWD',
        accountId: 'cash',
        categoryId: 'food',
        date: '2026-12-10',
        createdAt: '2026-12-10T12:00:00Z',
        updatedAt: '2026-12-10T12:00:00Z',
      },
      {
        id: 'tx3',
        type: 'transfer',
        amount: 10000,
        currency: 'TWD',
        accountId: 'bank',
        toAccountId: 'cash',
        date: '2026-12-11',
        createdAt: '2026-12-11T12:00:00Z',
        updatedAt: '2026-12-11T12:00:00Z',
      },
      {
        id: 'tx4',
        type: 'adjust',
        amount: -200,
        currency: 'TWD',
        accountId: 'cash',
        date: '2026-12-12',
        createdAt: '2026-12-12T12:00:00Z',
        updatedAt: '2026-12-12T12:00:00Z',
      },
    ];

    const balances = calculateAccountBalances(accounts, txs);
    expect(balances.bank).toBe(100000 + 50000 - 10000);
    expect(balances.cash).toBe(5000 - 1200 + 10000 - 200);

    const report = calculateMonthlyReport(txs, categories, '2026-12', {});
    expect(report.income).toBe(50000);
    expect(report.expense).toBe(1200);
    expect(report.balance).toBe(48800);
    expect(report.expenseByCategory[0]).toMatchObject({
      categoryId: 'food',
      categoryName: '飲食',
      amount: 1200,
      ratio: 1,
    });
  });

  it('supports 50+ accounts and computes net worth across cash, investments, and liabilities (F2, F3)', () => {
    const fiftyAccounts: Account[] = Array.from({ length: 55 }, (_, i) => ({
      id: `acc_${i}`,
      name: `帳戶 ${i + 1}`,
      institution: '測試銀行',
      type: i === 54 ? 'loan' : 'checking',
      currency: 'TWD',
      openingBalance: i === 54 ? -50000 : 10000,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    }));

    const trades: Trade[] = [
      {
        id: 'tr1',
        accountId: 'acc_0',
        symbol: '0050',
        market: 'TW',
        assetClass: 'etf',
        side: 'buy',
        quantity: 1000,
        price: 150,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2026-01-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '0050': { symbol: '0050', name: '元大台灣50', close: 200, priceDate: '2026-12-17', source: 'TWSE', fetchedAt: '2026-12-17' },
    };
    const fx: Record<string, FxRate> = {};

    const nw = calculateNetWorth({
      accounts: fiftyAccounts,
      transactions: [],
      trades,
      manualAssets: [],
      marketPrices: quotes,
      fxRates: fx,
      asOfDate: '2026-12-17',
    });

    // 54 checking accounts * 10,000 = 540,000 + 200,000 ETF = 740,000 assets; 50,000 liabilities
    expect(nw.totalAssets).toBe(740000);
    expect(nw.totalLiabilities).toBe(50000);
    expect(nw.netWorth).toBe(690000);
  });

  it('validates allocation targets sum to 100% and computes rebalancing amounts & drift alert (F4)', () => {
    expect(
      validateAllocationTargets({ stock: 30, etf: 30, cash: 20, bond: 20, property: 0, other: 0 })
    ).toBe(true);
    expect(
      validateAllocationTargets({ stock: 30, etf: 30, cash: 20, bond: 10, property: 0, other: 0 })
    ).toBe(false);

    const report = calculateAllocation(
      { stock: 400000, etf: 300000, cash: 300000, bond: 0, property: 0, other: 0 },
      {
        targets: { stock: 30, etf: 30, cash: 20, bond: 20, property: 0, other: 0 },
        driftThreshold: 5,
      }
    );

    expect(report.totalGrossAssets).toBe(1000000);
    expect(report.hasDriftAlert).toBe(true);
    const stockRow = report.rows.find((r) => r.category === 'stock')!;
    const bondRow = report.rows.find((r) => r.category === 'bond')!;
    expect(stockRow.driftPp).toBeCloseTo(10, 5);
    expect(stockRow.rebalanceAmount).toBe(-100000); // sell 100k
    expect(bondRow.rebalanceAmount).toBe(200000); // buy 200k
  });
});
