import { describe, expect, it } from 'vitest';
import { calculatePortfolio, calculateXirr, isPriceStale } from '../src/lib/portfolio';
import type { FxRate, MarketPrice, Trade } from '../src/types/domain';

function npvAtRate(cashFlows: Array<{ date: string; amount: number }>, r: number): number {
  const sorted = [...cashFlows].sort((a, b) => a.date.localeCompare(b.date));
  const d0 = Date.parse(`${sorted[0].date}T00:00:00Z`) / 86_400_000;
  return sorted.reduce((acc, cf) => {
    const di = Date.parse(`${cf.date}T00:00:00Z`) / 86_400_000;
    return acc + cf.amount / Math.pow(1 + r, (di - d0) / 365);
  }, 0);
}

describe('Portfolio Engine & 10 Verified Calculation Cases (F5)', () => {
  const emptyFx: Record<string, FxRate> = {};

  it('Case 1: 1-year buy and hold with fee matches exact formula within < 0.01pp', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '0050',
        market: 'TW',
        assetClass: 'etf',
        side: 'buy',
        quantity: 1000,
        price: 100,
        fee: 142,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '0050': { symbol: '0050', name: '元大台灣50', close: 115, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(1000);
    expect(h.totalCostBasis).toBe(100142);
    expect(h.marketValue).toBe(115000);
    expect(h.unrealizedPnL).toBe(14858);

    const expectedXirr = 115000 / 100142 - 1; // 365/365 = 1 year
    expect(h.xirr).not.toBeNull();
    expect(Math.abs((h.xirr! - expectedXirr) * 100)).toBeLessThan(0.01);
  });

  it('Case 2: Partial sell with average cost method, fees, and transaction tax', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '2330',
        market: 'TW',
        assetClass: 'stock',
        side: 'buy',
        quantity: 1000,
        price: 50,
        fee: 71,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
      {
        id: 't2',
        accountId: 'acc1',
        symbol: '2330',
        market: 'TW',
        assetClass: 'stock',
        side: 'buy',
        quantity: 1000,
        price: 70,
        fee: 99,
        tax: 0,
        currency: 'TWD',
        date: '2025-03-01',
      },
      {
        id: 't3',
        accountId: 'acc1',
        symbol: '2330',
        market: 'TW',
        assetClass: 'stock',
        side: 'sell',
        quantity: 1000,
        price: 80,
        fee: 114,
        tax: 240,
        currency: 'TWD',
        date: '2025-07-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '2330': { symbol: '2330', name: '台積電', close: 85, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(1000);
    expect(h.totalCostBasis).toBe(60085);
    expect(h.realizedPnL).toBe(19561);
    expect(h.unrealizedPnL).toBe(24915);
    expect(h.totalReturnAmount).toBe(44476);
    expect(h.xirr).not.toBeNull();
    expect(Math.abs(npvAtRate(h.cashFlows, h.xirr!))).toBeLessThan(0.01);
  });

  it('Case 3: Cash dividend income included in total return and XIRR', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '0056',
        market: 'TW',
        assetClass: 'etf',
        side: 'buy',
        quantity: 1000,
        price: 100,
        fee: 142,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
      {
        id: 't2',
        accountId: 'acc1',
        symbol: '0056',
        market: 'TW',
        assetClass: 'etf',
        side: 'cashDividend',
        quantity: 1,
        price: 5000,
        fee: 10,
        tax: 0,
        currency: 'TWD',
        date: '2025-07-02',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '0056': { symbol: '0056', name: '元大高股息', close: 105, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.dividendIncome).toBe(4990);
    expect(h.unrealizedPnL).toBe(4858);
    expect(h.totalReturnAmount).toBe(9848);
    expect(h.xirr).not.toBeNull();
    expect(Math.abs(npvAtRate(h.cashFlows, h.xirr!))).toBeLessThan(0.01);
  });

  it('Case 4: Stock dividend increases shares while preserving total cost basis', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '2884',
        market: 'TW',
        assetClass: 'stock',
        side: 'buy',
        quantity: 1000,
        price: 100,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
      {
        id: 't2',
        accountId: 'acc1',
        symbol: '2884',
        market: 'TW',
        assetClass: 'stock',
        side: 'stockDividend',
        quantity: 100,
        price: 0,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-08-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '2884': { symbol: '2884', name: '玉山金', close: 100, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(1100);
    expect(h.totalCostBasis).toBe(100000);
    expect(h.marketValue).toBe(110000);
    expect(h.unrealizedPnL).toBe(10000);
    expect(Math.abs((h.xirr! - 0.1) * 100)).toBeLessThan(0.01);
  });

  it('Case 5: 1-for-2 stock split doubles shares and halves average cost', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '0050',
        market: 'TW',
        assetClass: 'etf',
        side: 'buy',
        quantity: 500,
        price: 200,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
      {
        id: 't2',
        accountId: 'acc1',
        symbol: '0050',
        market: 'TW',
        assetClass: 'etf',
        side: 'split',
        quantity: 2,
        price: 0,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-06-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '0050': { symbol: '0050', name: '元大台灣50', close: 120, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(1000);
    expect(h.avgCostPerShare).toBe(100);
    expect(h.marketValue).toBe(120000);
    expect(Math.abs((h.xirr! - 0.2) * 100)).toBeLessThan(0.01);
  });

  it('Case 6: Reverse split (merge 0.5x) followed by partial sell', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        accountId: 'acc1',
        symbol: '2412',
        market: 'TW',
        assetClass: 'stock',
        side: 'buy',
        quantity: 2000,
        price: 20,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-01-01',
      },
      {
        id: 't2',
        accountId: 'acc1',
        symbol: '2412',
        market: 'TW',
        assetClass: 'stock',
        side: 'split',
        quantity: 0.5,
        price: 0,
        fee: 0,
        tax: 0,
        currency: 'TWD',
        date: '2025-04-01',
      },
      {
        id: 't3',
        accountId: 'acc1',
        symbol: '2412',
        market: 'TW',
        assetClass: 'stock',
        side: 'sell',
        quantity: 400,
        price: 50,
        fee: 0,
        tax: 60,
        currency: 'TWD',
        date: '2025-10-01',
      },
    ];
    const quotes: Record<string, MarketPrice> = {
      '2412': { symbol: '2412', name: '中華電', close: 55, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(600);
    expect(h.totalCostBasis).toBe(24000);
    expect(h.realizedPnL).toBe(3940);
    expect(h.unrealizedPnL).toBe(9000);
    expect(Math.abs(npvAtRate(h.cashFlows, h.xirr!))).toBeLessThan(0.01);
  });

  it('Case 7: Periodic DCA buys + dividend reaches zero NPV within < 0.01pp', () => {
    const trades: Trade[] = [
      { id: '1', accountId: 'a', symbol: '006208', market: 'TW', assetClass: 'etf', side: 'buy', quantity: 100, price: 100, fee: 0, tax: 0, currency: 'TWD', date: '2025-01-01' },
      { id: '2', accountId: 'a', symbol: '006208', market: 'TW', assetClass: 'etf', side: 'buy', quantity: 100, price: 110, fee: 0, tax: 0, currency: 'TWD', date: '2025-05-01' },
      { id: '3', accountId: 'a', symbol: '006208', market: 'TW', assetClass: 'etf', side: 'buy', quantity: 100, price: 120, fee: 0, tax: 0, currency: 'TWD', date: '2025-09-01' },
      { id: '4', accountId: 'a', symbol: '006208', market: 'TW', assetClass: 'etf', side: 'cashDividend', quantity: 1, price: 900, fee: 0, tax: 0, currency: 'TWD', date: '2025-11-01' },
    ];
    const quotes: Record<string, MarketPrice> = {
      '006208': { symbol: '006208', name: '富邦台50', close: 130, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.shares).toBe(300);
    expect(h.totalCostBasis).toBe(33000);
    expect(h.marketValue).toBe(39000);
    expect(h.totalReturnAmount).toBe(6900);
    expect(h.xirr).not.toBeNull();
    expect(Math.abs(npvAtRate(h.cashFlows, h.xirr!))).toBeLessThan(0.01);
  });

  it('Case 8: Negative return (loss) computes exact negative XIRR', () => {
    const trades: Trade[] = [
      { id: '1', accountId: 'a', symbol: '2002', market: 'TW', assetClass: 'stock', side: 'buy', quantity: 1000, price: 100, fee: 142, tax: 0, currency: 'TWD', date: '2025-01-01' },
    ];
    const quotes: Record<string, MarketPrice> = {
      '2002': { symbol: '2002', name: '中鋼', close: 80, priceDate: '2026-01-01', source: 'TWSE', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    const expected = 80000 / 100142 - 1;
    expect(h.unrealizedPnL).toBe(-20142);
    expect(Math.abs((h.xirr! - expected) * 100)).toBeLessThan(0.01);
  });

  it('Case 9: Full exit position (0 remaining shares) annualizes realized return', () => {
    const trades: Trade[] = [
      { id: '1', accountId: 'a', symbol: '2603', market: 'TW', assetClass: 'stock', side: 'buy', quantity: 1000, price: 100, fee: 0, tax: 0, currency: 'TWD', date: '2025-01-01' },
      { id: '2', accountId: 'a', symbol: '2603', market: 'TW', assetClass: 'stock', side: 'sell', quantity: 1000, price: 125, fee: 0, tax: 375, currency: 'TWD', date: '2025-07-02' },
    ];
    const res = calculatePortfolio(trades, {}, emptyFx, '2026-01-01');
    const h = res.holdings[0];
    const expected = Math.pow(124625 / 100000, 365 / 182) - 1;
    expect(h.shares).toBe(0);
    expect(h.marketValue).toBe(0);
    expect(h.realizedPnL).toBe(24625);
    expect(Math.abs((h.xirr! - expected) * 100)).toBeLessThan(0.01);
  });

  it('Case 10: Multi-year USD holding converted via FxRate', () => {
    const trades: Trade[] = [
      { id: '1', accountId: 'us1', symbol: 'VTI', market: 'US', assetClass: 'etf', side: 'buy', quantity: 10, price: 150, fee: 0, tax: 0, currency: 'USD', date: '2024-01-01' },
    ];
    const quotes: Record<string, MarketPrice> = {
      VTI: { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', close: 181.5, priceDate: '2026-01-01', source: 'Manual', fetchedAt: '2026-01-01' },
    };
    const fx: Record<string, FxRate> = {
      USD_TWD: { pair: 'USD_TWD', rate: 32, rateDate: '2026-01-01', source: 'BOT', fetchedAt: '2026-01-01' },
    };

    const res = calculatePortfolio(trades, quotes, fx, '2026-01-01');
    const h = res.holdings[0];
    expect(h.totalCostBasis).toBe(48000);
    expect(h.marketValue).toBe(58080);
    const expected = Math.pow(58080 / 48000, 365 / 731) - 1;
    expect(Math.abs((h.xirr! - expected) * 100)).toBeLessThan(0.01);
  });

  it('flags market price as stale only when > 1 trading day (weekday) has elapsed (N4)', () => {
    // Friday 2026-12-11 -> Monday 2026-12-14 is 1 weekday (not stale)
    expect(isPriceStale('2026-12-11', '2026-12-14')).toBe(false);
    // Friday 2026-12-11 -> Tuesday 2026-12-15 is 2 weekdays (stale)
    expect(isPriceStale('2026-12-11', '2026-12-15')).toBe(true);
    // Missing quote is stale
    expect(isPriceStale(undefined, '2026-12-15')).toBe(true);
  });

  it('returns null XIRR when cash flows lack opposite signs', () => {
    expect(calculateXirr([{ date: '2025-01-01', amount: -1000, description: 'buy' }])).toBeNull();
    expect(
      calculateXirr([
        { date: '2025-01-01', amount: -1000, description: 'buy' },
        { date: '2025-02-01', amount: -500, description: 'buy' },
      ])
    ).toBeNull();
  });
});
