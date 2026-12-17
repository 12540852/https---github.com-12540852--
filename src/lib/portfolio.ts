import type { CurrencyCode, FxRate, MarketPrice, Trade } from '../types/domain';
import { convertToTwd, toMajorUnits, toMinorUnits } from './money';

export interface CashFlowItem {
  date: string; // YYYY-MM-DD
  amount: number; // signed TWD minor unit (outflow negative, inflow positive)
  description: string;
}

export interface FormulaTrace {
  title: string;
  formula: string;
  steps: string[];
  priceDate?: string;
  priceSource?: string;
  isStalePrice?: boolean;
  tradeCount: number;
}

export interface HoldingSummary {
  symbol: string;
  name: string;
  market: 'TW' | 'US';
  assetClass: 'stock' | 'etf' | 'bond' | 'other';
  shares: number;
  avgCostPerShare: number; // in trade currency major units
  totalCostBasis: number; // in TWD (integer)
  marketPrice: number; // latest close or fallback
  priceDate?: string;
  priceSource?: string;
  isStalePrice: boolean;
  hasMarketQuote: boolean;
  marketValue: number; // in TWD (integer)
  unrealizedPnL: number; // in TWD (integer)
  unrealizedReturnRate: number; // ratio e.g. 0.12 = 12%
  realizedPnL: number; // in TWD (integer)
  dividendIncome: number; // in TWD (integer)
  totalInvestedCash: number; // cumulative cash outflow in TWD
  totalProceedsCash: number; // cumulative cash inflow (sells + cash dividends) in TWD
  totalReturnAmount: number; // unrealized + realized + dividends
  totalReturnRate: number; // totalReturnAmount / totalInvestedCash
  xirr: number | null; // annualized return rate, null if uncomputable
  cashFlows: CashFlowItem[];
  trace: FormulaTrace;
}

export interface PortfolioSummary {
  holdings: HoldingSummary[];
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedPnL: number;
  totalRealizedPnL: number;
  totalDividendIncome: number;
  totalInvestedCash: number;
  totalReturnAmount: number;
  totalReturnRate: number;
  portfolioXirr: number | null;
  cashFlows: CashFlowItem[];
  hasAnyStalePrice: boolean;
}

function parseUtcDays(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Count weekdays (Mon-Fri) strictly between two YYYY-MM-DD dates.
 * Used to flag market prices older than 1 trading day (N4).
 */
export function isPriceStale(priceDate: string | undefined, referenceDate: string): boolean {
  if (!priceDate) return true;
  const start = parseUtcDays(priceDate);
  const end = parseUtcDays(referenceDate);
  if (end <= start) return false;

  let weekdays = 0;
  for (let day = start + 1; day <= end; day++) {
    const dt = new Date(day * 86_400_000);
    const dow = dt.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      weekdays += 1;
    }
  }
  return weekdays > 1;
}

/**
 * Solve XIRR using PRD formula:
 * sum_{i=0}^{n} C_i / (1 + r)^((d_i - d_0)/365) = 0
 * Uses safeguarded Newton-Raphson followed by bisection fallback.
 */
export function calculateXirr(cashFlows: CashFlowItem[]): number | null {
  if (cashFlows.length < 2) return null;

  const sorted = [...cashFlows]
    .filter((cf) => cf.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length < 2) return null;

  const hasPositive = sorted.some((c) => c.amount > 0);
  const hasNegative = sorted.some((c) => c.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const d0 = parseUtcDays(sorted[0].date);
  const dn = parseUtcDays(sorted[sorted.length - 1].date);
  if (dn === d0) return null;

  const items = sorted.map((c) => ({
    amount: c.amount,
    years: (parseUtcDays(c.date) - d0) / 365,
  }));

  const npv = (r: number): number => {
    const base = 1 + r;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (const item of items) {
      sum += item.amount / Math.pow(base, item.years);
    }
    return sum;
  };

  const dNpv = (r: number): number => {
    const base = 1 + r;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (const item of items) {
      if (item.years === 0) continue;
      sum -= (item.years * item.amount) / Math.pow(base, item.years + 1);
    }
    return sum;
  };

  // Newton-Raphson from a few reasonable initial guesses
  for (const initialGuess of [0.1, 0.0, 0.5, -0.2]) {
    let r = initialGuess;
    let converged = true;
    for (let iter = 0; iter < 60; iter++) {
      const f = npv(r);
      const df = dNpv(r);
      if (!Number.isFinite(f) || !Number.isFinite(df) || Math.abs(df) < 1e-12) {
        converged = false;
        break;
      }
      if (Math.abs(f) < 1e-7) {
        if (r > -0.9999 && r < 100) return r;
        break;
      }
      const next = r - f / df;
      if (next <= -0.9999 || next > 100 || !Number.isFinite(next)) {
        converged = false;
        break;
      }
      if (Math.abs(next - r) < 1e-9) {
        return next;
      }
      r = next;
    }
    if (converged && Math.abs(npv(r)) < 1e-4) {
      return r;
    }
  }

  // Bracket + Bisection fallback
  const grid = [
    -0.99, -0.95, -0.9, -0.8, -0.6, -0.4, -0.2, -0.05, 0, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 25,
    50,
  ];
  for (let i = 0; i < grid.length - 1; i++) {
    let lo = grid[i];
    let hi = grid[i + 1];
    let flo = npv(lo);
    let fhi = npv(hi);
    if (!Number.isFinite(flo) || !Number.isFinite(fhi)) continue;
    if (Math.abs(flo) < 1e-7) return lo;
    if (flo * fhi < 0) {
      for (let iter = 0; iter < 100; iter++) {
        const mid = (lo + hi) / 2;
        const fmid = npv(mid);
        if (Math.abs(fmid) < 1e-7 || hi - lo < 1e-9) return mid;
        if (flo * fmid <= 0) {
          hi = mid;
          fhi = fmid;
        } else {
          lo = mid;
          flo = fmid;
        }
      }
      return (lo + hi) / 2;
    }
  }

  return null;
}

function tradeAmountToTwd(
  majorAmount: number,
  currency: CurrencyCode,
  fxRates: Record<string, FxRate>
): number {
  const minor = toMinorUnits(majorAmount, currency);
  return convertToTwd(minor, currency, fxRates).twd;
}

function feeTaxToTwd(
  minorAmount: number,
  currency: CurrencyCode,
  fxRates: Record<string, FxRate>
): number {
  return convertToTwd(minorAmount, currency, fxRates).twd;
}

/**
 * Compute per-symbol and total portfolio metrics using average cost method (v1.0).
 * Pure function with zero side effects; produces inspectable formulas (N3).
 */
export function calculatePortfolio(
  trades: Trade[],
  marketPrices: Record<string, MarketPrice>,
  fxRates: Record<string, FxRate>,
  asOfDate: string
): PortfolioSummary {
  const bySymbol = new Map<string, Trade[]>();
  for (const t of trades) {
    const list = bySymbol.get(t.symbol) ?? [];
    list.push(t);
    bySymbol.set(t.symbol, list);
  }

  const holdings: HoldingSummary[] = [];
  const allCashFlows: CashFlowItem[] = [];

  for (const [symbol, symbolTrades] of bySymbol.entries()) {
    const ordered = [...symbolTrades].sort((a, b) => a.date.localeCompare(b.date));
    let shares = 0;
    let costPoolTwd = 0; // remaining cost basis in TWD
    let realizedPnL = 0;
    let dividendIncome = 0;
    let totalInvestedCash = 0;
    let totalProceedsCash = 0;
    let lastTradePrice = 0;
    const cashFlows: CashFlowItem[] = [];
    const traceSteps: string[] = [];

    const sample = ordered[0];
    const quote = marketPrices[symbol];
    const displayName = quote?.name || sample.name || symbol;

    for (const tr of ordered) {
      const feeTwd = feeTaxToTwd(tr.fee, tr.currency, fxRates);
      const taxTwd = feeTaxToTwd(tr.tax, tr.currency, fxRates);

      if (tr.side === 'buy') {
        const grossTwd = tradeAmountToTwd(tr.quantity * tr.price, tr.currency, fxRates);
        const totalOutflow = grossTwd + feeTwd + taxTwd;
        shares += tr.quantity;
        costPoolTwd += totalOutflow;
        totalInvestedCash += totalOutflow;
        lastTradePrice = tr.price;
        cashFlows.push({
          date: tr.date,
          amount: -totalOutflow,
          description: `${symbol} 買進 ${tr.quantity} 股 @ ${tr.price}`,
        });
        traceSteps.push(
          `${tr.date} 買進 ${tr.quantity} 股 × ${tr.price} + 手續費/稅 = 成本 +${totalOutflow.toLocaleString('zh-TW')} 元`
        );
      } else if (tr.side === 'sell') {
        const grossTwd = tradeAmountToTwd(tr.quantity * tr.price, tr.currency, fxRates);
        const netProceeds = grossTwd - feeTwd - taxTwd;
        const avgCostTwd = shares > 0 ? costPoolTwd / shares : 0;
        const soldCostTwd = Math.round(avgCostTwd * tr.quantity);
        const pnl = netProceeds - soldCostTwd;

        shares = Math.max(0, shares - tr.quantity);
        costPoolTwd = Math.max(0, costPoolTwd - soldCostTwd);
        realizedPnL += pnl;
        totalProceedsCash += netProceeds;
        lastTradePrice = tr.price;
        cashFlows.push({
          date: tr.date,
          amount: netProceeds,
          description: `${symbol} 賣出 ${tr.quantity} 股 @ ${tr.price}`,
        });
        traceSteps.push(
          `${tr.date} 賣出 ${tr.quantity} 股：淨收入 ${netProceeds.toLocaleString('zh-TW')} − 平均成本 ${soldCostTwd.toLocaleString('zh-TW')} = 已實現損益 ${pnl.toLocaleString('zh-TW')} 元`
        );
      } else if (tr.side === 'cashDividend') {
        // Cash dividend can be stored either as total payout (quantity=1, price=amount) or per-share (quantity=shares, price=dps)
        const grossDivTwd = tradeAmountToTwd(tr.quantity * tr.price, tr.currency, fxRates);
        const netDivTwd = grossDivTwd - feeTwd - taxTwd;
        dividendIncome += netDivTwd;
        totalProceedsCash += netDivTwd;
        cashFlows.push({
          date: tr.date,
          amount: netDivTwd,
          description: `${symbol} 現金股利`,
        });
        traceSteps.push(
          `${tr.date} 現金股利淨額 +${netDivTwd.toLocaleString('zh-TW')} 元`
        );
      } else if (tr.side === 'stockDividend') {
        // Stock dividend adds bonus shares at zero cash outflow, lowering average cost per share
        shares += tr.quantity;
        traceSteps.push(
          `${tr.date} 股票股利 +${tr.quantity} 股（總成本維持 ${Math.round(costPoolTwd).toLocaleString('zh-TW')} 元，平均成本下降）`
        );
      } else if (tr.side === 'split') {
        // Split multiplier stored in quantity (e.g. 2 = 1拆2, 0.5 = 2併1)
        if (tr.quantity > 0) {
          shares = shares * tr.quantity;
          traceSteps.push(
            `${tr.date} 股票分割/合併 ×${tr.quantity}（持股數變為 ${shares} 股，總成本不變）`
          );
        }
      }
    }

    const totalCostBasis = Math.round(costPoolTwd);
    const hasMarketQuote = Boolean(quote);
    const effectivePrice = quote ? quote.close : lastTradePrice;
    const marketValue =
      shares > 0
        ? tradeAmountToTwd(shares * effectivePrice, sample.currency, fxRates)
        : 0;
    const avgCostPerShare =
      shares > 0
        ? toMajorUnits(
            sample.currency === 'TWD'
              ? Math.round(costPoolTwd / shares)
              : Math.round((costPoolTwd / shares) * 100),
            sample.currency
          )
        : 0;

    const unrealizedPnL = shares > 0 ? marketValue - totalCostBasis : 0;
    const unrealizedReturnRate =
      totalCostBasis > 0 ? unrealizedPnL / totalCostBasis : 0;
    const totalReturnAmount = unrealizedPnL + realizedPnL + dividendIncome;
    const totalReturnRate =
      totalInvestedCash > 0 ? totalReturnAmount / totalInvestedCash : 0;

    const xirrFlows = [...cashFlows];
    if (shares > 0 && marketValue > 0) {
      xirrFlows.push({
        date: quote?.priceDate || asOfDate,
        amount: marketValue,
        description: `${symbol} 期末市值（依 ${quote?.priceDate || asOfDate} 收盤價）`,
      });
    }
    const xirr = calculateXirr(xirrFlows);

    const stale = shares > 0 ? isPriceStale(quote?.priceDate, asOfDate) : false;

    allCashFlows.push(...cashFlows);

    holdings.push({
      symbol,
      name: displayName,
      market: sample.market,
      assetClass: sample.assetClass === 'etf' ? 'etf' : 'stock',
      shares,
      avgCostPerShare,
      totalCostBasis,
      marketPrice: effectivePrice,
      priceDate: quote?.priceDate,
      priceSource: quote?.source,
      isStalePrice: stale,
      hasMarketQuote,
      marketValue,
      unrealizedPnL,
      unrealizedReturnRate,
      realizedPnL,
      dividendIncome,
      totalInvestedCash,
      totalProceedsCash,
      totalReturnAmount,
      totalReturnRate,
      xirr,
      cashFlows: xirrFlows,
      trace: {
        title: `${symbol} ${displayName} 績效計算明細`,
        formula:
          '平均成本法：總報酬 = 未實現損益(期末市值 − 剩餘成本) + 已實現損益 + 現金股利；XIRR 滿足 Σ Cᵢ / (1+r)^((dᵢ−d₀)/365) = 0',
        steps: [
          ...traceSteps,
          `期末持股 ${shares} 股 × 報價 ${effectivePrice}（${quote?.priceDate || '最近成交價'}）= 市值 ${marketValue.toLocaleString('zh-TW')} 元`,
          `未實現損益 ${unrealizedPnL.toLocaleString('zh-TW')} + 已實現 ${realizedPnL.toLocaleString('zh-TW')} + 股利 ${dividendIncome.toLocaleString('zh-TW')} = 總報酬 ${totalReturnAmount.toLocaleString('zh-TW')} 元 (${(totalReturnRate * 100).toFixed(2)}%)`,
        ],
        priceDate: quote?.priceDate,
        priceSource: quote?.source,
        isStalePrice: stale,
        tradeCount: ordered.length,
      },
    });
  }

  const totalMarketValue = holdings.reduce((s, h) => s + h.marketValue, 0);
  const totalCostBasis = holdings.reduce((s, h) => s + h.totalCostBasis, 0);
  const totalUnrealizedPnL = holdings.reduce((s, h) => s + h.unrealizedPnL, 0);
  const totalRealizedPnL = holdings.reduce((s, h) => s + h.realizedPnL, 0);
  const totalDividendIncome = holdings.reduce((s, h) => s + h.dividendIncome, 0);
  const totalInvestedCash = holdings.reduce((s, h) => s + h.totalInvestedCash, 0);
  const totalReturnAmount = totalUnrealizedPnL + totalRealizedPnL + totalDividendIncome;
  const totalReturnRate =
    totalInvestedCash > 0 ? totalReturnAmount / totalInvestedCash : 0;

  const portfolioFlows = [...allCashFlows];
  if (totalMarketValue > 0) {
    portfolioFlows.push({
      date: asOfDate,
      amount: totalMarketValue,
      description: '投資組合期末總市值',
    });
  }
  const portfolioXirr = calculateXirr(portfolioFlows);

  return {
    holdings: holdings.sort((a, b) => b.marketValue - a.marketValue),
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedPnL,
    totalRealizedPnL,
    totalDividendIncome,
    totalInvestedCash,
    totalReturnAmount,
    totalReturnRate,
    portfolioXirr,
    cashFlows: portfolioFlows,
    hasAnyStalePrice: holdings.some((h) => h.shares > 0 && h.isStalePrice),
  };
}
