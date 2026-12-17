import React, { useState } from 'react';
import { AlertTriangle, Calculator, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { todayIsoDate } from '../lib/defaults';
import { formatMoney, formatPercent, getPnLTextClass, toMinorUnits } from '../lib/money';
import type { AllocationCategory, CurrencyCode, MarketCode, TradeSide } from '../types/domain';

const SIDE_LABELS: Record<TradeSide, string> = {
  buy: '買進',
  sell: '賣出',
  cashDividend: '現金股利',
  stockDividend: '股票股利',
  split: '分割／合併',
};

export const PortfolioPage: React.FC = () => {
  const {
    dataset,
    portfolio,
    setActiveFormula,
    addTrade,
    deleteTrade,
    updateCustomMarketPrice,
  } = useApp();

  const conv = dataset.settings.colorConvention;
  const stockAccounts = dataset.accounts.filter((a) => !a.archived);

  const [showTradeForm, setShowTradeForm] = useState(false);
  const [accountId, setAccountId] = useState(stockAccounts[0]?.id || 'default');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [market, setMarket] = useState<MarketCode>('TW');
  const [assetClass, setAssetClass] = useState<AllocationCategory>('etf');
  const [side, setSide] = useState<TradeSide>('buy');
  const [quantity, setQuantity] = useState('1000');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState('0');
  const [tax, setTax] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>('TWD');
  const [date, setDate] = useState(todayIsoDate());

  // Optional quote updater (for N4 testing / non-listed symbols; never modifies return rate directly)
  const [quoteSymbol, setQuoteSymbol] = useState('');
  const [quotePrice, setQuotePrice] = useState('');

  const handleAddTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    const qty = Number(quantity);
    const prc = Number(price) || 0;
    if (!cleanSymbol || !Number.isFinite(qty) || qty <= 0) return;

    await addTrade({
      accountId: accountId || stockAccounts[0]?.id || 'default',
      symbol: cleanSymbol,
      name: name.trim() || undefined,
      market,
      assetClass,
      side,
      quantity: qty,
      price: prc,
      fee: toMinorUnits(Number(fee) || 0, currency),
      tax: toMinorUnits(Number(tax) || 0, currency),
      currency,
      date,
    });

    setSymbol('');
    setName('');
    setPrice('');
    setFee('0');
    setTax('0');
    setShowTradeForm(false);
  };

  const handleQuoteUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = quoteSymbol.trim().toUpperCase();
    const close = Number(quotePrice);
    if (!sym || !Number.isFinite(close) || close <= 0) return;
    const existing = portfolio.holdings.find((h) => h.symbol === sym);
    updateCustomMarketPrice(sym, existing?.name || sym, close, todayIsoDate());
    setQuoteSymbol('');
    setQuotePrice('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">投資績效（平均成本法 & XIRR）</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            所有報酬率皆由交易紀錄即時運算，無法手動竄改；點擊任一績效可檢視公式與報價來源（N3 / N4）
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTradeForm((v) => !v)}
          className="flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span>新增投資交易</span>
        </button>
      </div>

      {/* Portfolio KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">持股總市值</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{formatMoney(portfolio.totalMarketValue)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">未實現損益</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${getPnLTextClass(portfolio.totalUnrealizedPnL, conv)}`}>
            {formatMoney(portfolio.totalUnrealizedPnL, 'TWD', { showSign: true })}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">已實現損益</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${getPnLTextClass(portfolio.totalRealizedPnL, conv)}`}>
            {formatMoney(portfolio.totalRealizedPnL, 'TWD', { showSign: true })}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">累計股利收入</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${getPnLTextClass(portfolio.totalDividendIncome, conv)}`}>
            {formatMoney(portfolio.totalDividendIncome, 'TWD', { showSign: true })}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">資金加權年化 (XIRR)</p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${getPnLTextClass(
              portfolio.portfolioXirr ?? 0,
              conv
            )}`}
          >
            {portfolio.portfolioXirr !== null
              ? formatPercent(portfolio.portfolioXirr, { showSign: true })
              : '—'}
          </p>
        </div>
      </div>

      {/* Add Trade Form */}
      {showTradeForm && (
        <form
          onSubmit={handleAddTrade}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              交易類型
            </label>
            <select
              value={side}
              onChange={(e) => setSide(e.target.value as TradeSide)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {Object.entries(SIDE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              標的代號 *
            </label>
            <input
              type="text"
              required
              placeholder="例如：0050、2330"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              名稱（選填）
            </label>
            <input
              type="text"
              placeholder="例如：元大台灣50"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              類別 / 市場
            </label>
            <div className="flex gap-2">
              <select
                value={assetClass}
                onChange={(e) => setAssetClass(e.target.value as AllocationCategory)}
                className="flex-1 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="etf">ETF</option>
                <option value="stock">個股</option>
              </select>
              <select
                value={market}
                onChange={(e) => {
                  const m = e.target.value as MarketCode;
                  setMarket(m);
                  setCurrency(m === 'US' ? 'USD' : 'TWD');
                }}
                className="w-24 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="TW">台股</option>
                <option value="US">美股</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {side === 'cashDividend'
                ? '基準單位（總金額填 1）'
                : side === 'split'
                  ? '分割倍率（1拆2填 2）'
                  : '股數 *'}
            </label>
            <input
              type="number"
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {side === 'cashDividend' ? '股利金額' : '成交單價'}（{currency}）
            </label>
            <input
              type="number"
              step="any"
              required={side !== 'stockDividend' && side !== 'split'}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              手續費 / 證交稅
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="手續費"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="number"
                placeholder="證交稅"
                value={tax}
                onChange={(e) => setTax(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              交易日期 / 帳戶
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {stockAccounts.length === 0 ? (
                  <option value="default">預設證券帳戶</option>
                ) : (
                  stockAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-4">
            <button
              type="button"
              onClick={() => setShowTradeForm(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              儲存交易
            </button>
          </div>
        </form>
      )}

      {/* Holdings Table */}
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h3 className="font-bold">持股明細與可追溯績效</h3>
        </div>
        {portfolio.holdings.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">尚無投資交易紀錄</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">標的</th>
                <th className="px-4 py-3 text-right">股數 / 均價</th>
                <th className="px-4 py-3 text-right">收盤價 / 資料日</th>
                <th className="px-4 py-3 text-right">市值</th>
                <th className="px-4 py-3 text-right">未實現損益</th>
                <th className="px-4 py-3 text-right">總報酬 / XIRR</th>
                <th className="px-4 py-3 text-center">公式來源</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {portfolio.holdings.map((h) => (
                <tr key={h.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-bold">{h.symbol}</div>
                    <div className="text-xs text-slate-500">{h.name}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div>{h.shares.toLocaleString('zh-TW')} 股</div>
                    <div className="text-xs text-slate-500">均價 {h.avgCostPerShare.toFixed(2)}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div>{h.marketPrice}</div>
                    <div className="flex items-center justify-end gap-1 text-xs text-slate-500">
                      <span>{h.priceDate || '無公開報價'}</span>
                      {h.isStalePrice && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          過期
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">
                    {formatMoney(h.marketValue)}
                  </td>
                  <td className={`px-4 py-3 text-right font-semibold tabular-nums ${getPnLTextClass(h.unrealizedPnL, conv)}`}>
                    <div>{formatMoney(h.unrealizedPnL, 'TWD', { showSign: true })}</div>
                    <div className="text-xs">{formatPercent(h.unrealizedReturnRate, { showSign: true })}</div>
                  </td>
                  <td className={`px-4 py-3 text-right font-semibold tabular-nums ${getPnLTextClass(h.totalReturnAmount, conv)}`}>
                    <button
                      type="button"
                      onClick={() => setActiveFormula(h.trace)}
                      className="underline decoration-dotted underline-offset-4 hover:opacity-80"
                    >
                      <div>{formatPercent(h.totalReturnRate, { showSign: true })}</div>
                      <div className="text-xs">
                        XIRR {h.xirr !== null ? formatPercent(h.xirr, { showSign: true }) : '—'}
                      </div>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setActiveFormula(h.trace)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      <span>驗算公式</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Quote refresher for non-TWSE / offline reference */}
      <form
        onSubmit={handleQuoteUpdate}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="text-xs text-slate-500">
          台股/ETF 正式上線後由 GitHub Actions 每日 15:30 寫入收盤價；離線模式可在此暫時更新收盤價參考值（無法修改報酬率）。
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="代號 (如 0050)"
            value={quoteSymbol}
            onChange={(e) => setQuoteSymbol(e.target.value)}
            className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            step="any"
            placeholder="收盤價"
            value={quotePrice}
            onChange={(e) => setQuotePrice(e.target.value)}
            className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            更新參考價
          </button>
        </div>
      </form>

      {/* Trade History */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h3 className="font-bold">投資交易紀錄（共 {dataset.trades.length} 筆）</h3>
        </div>
        {dataset.trades.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">尚無交易明細</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {[...dataset.trades]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((tr) => (
                <li key={tr.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <span className="font-bold">{tr.symbol}</span>
                    <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                      {SIDE_LABELS[tr.side]}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      {tr.date} ・ 數量 {tr.quantity} ・ 單價 {tr.price} {tr.currency}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="刪除投資交易"
                    onClick={() => deleteTrade(tr.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
};
