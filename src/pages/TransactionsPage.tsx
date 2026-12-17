import React, { useMemo, useState } from 'react';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { EChartBox } from '../components/EChartBox';
import { useApp } from '../context/AppContext';
import { todayIsoDate } from '../lib/defaults';
import { calculateMonthlyReport } from '../lib/finance';
import { formatMoney, getPnLTextClass } from '../lib/money';

export const TransactionsPage: React.FC = () => {
  const {
    dataset,
    fxRates,
    openQuickAdd,
    openEditTransaction,
    deleteTransaction,
  } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(() => todayIsoDate().slice(0, 7));
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [keyword, setKeyword] = useState('');

  const conv = dataset.settings.colorConvention;
  const accountMap = useMemo(
    () => new Map(dataset.accounts.map((a) => [a.id, a])),
    [dataset.accounts]
  );
  const categoryMap = useMemo(
    () => new Map(dataset.categories.map((c) => [c.id, c])),
    [dataset.categories]
  );

  const report = useMemo(
    () => calculateMonthlyReport(dataset.transactions, dataset.categories, selectedMonth, fxRates),
    [dataset.transactions, dataset.categories, selectedMonth, fxRates]
  );

  const filteredTransactions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return dataset.transactions
      .filter((tx) => tx.date.startsWith(selectedMonth))
      .filter((tx) => (categoryFilter === 'all' ? true : tx.categoryId === categoryFilter))
      .filter((tx) =>
        accountFilter === 'all'
          ? true
          : tx.accountId === accountFilter || tx.toAccountId === accountFilter
      )
      .filter((tx) => {
        if (!q) return true;
        const catName = tx.categoryId ? categoryMap.get(tx.categoryId)?.name || '' : '';
        const accName = accountMap.get(tx.accountId)?.name || '';
        return (
          (tx.note || '').toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          accName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [dataset.transactions, selectedMonth, categoryFilter, accountFilter, keyword, categoryMap, accountMap]);

  const barOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { top: 12, right: 16, bottom: 28, left: 64 },
      xAxis: {
        type: 'category',
        data: report.expenseByCategory.map((c) => c.categoryName),
        axisLabel: { color: '#64748b' },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#64748b' },
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      },
      series: [
        {
          name: '支出金額',
          type: 'bar',
          data: report.expenseByCategory.map((c) => c.amount),
          itemStyle: { color: '#059669', borderRadius: [6, 6, 0, 0] },
        },
      ],
    }),
    [report.expenseByCategory]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">收支明細與月報</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            支援依月份、分類、帳戶與關鍵字篩選（轉帳與餘額調整不計入收支）
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="選擇月份"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={openQuickAdd}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            ＋ 新增
          </button>
        </div>
      </div>

      {/* Monthly Report Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">本月收支彙總</h3>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">總收入</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(report.income, conv)}`}>
                {formatMoney(report.income)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">總支出</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(-report.expense, conv)}`}>
                {formatMoney(report.expense)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">結餘</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(report.balance, conv)}`}>
                {formatMoney(report.balance, 'TWD', { showSign: true })}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            與上月支出（{formatMoney(report.prevMonthExpense)}）比較：
            {report.expenseChangeAmount === 0
              ? ' 持平'
              : ` ${formatMoney(report.expenseChangeAmount, 'TWD', { showSign: true })}`}
            {report.expenseChangeRate !== null
              ? ` (${(report.expenseChangeRate * 100).toFixed(1)}%)`
              : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">支出分類排行</h3>
          {report.expenseByCategory.length > 0 ? (
            <EChartBox option={barOption} height={170} />
          ) : (
            <p className="py-12 text-center text-sm text-slate-400">本月尚無支出分類統計</p>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="搜尋備註、分類或帳戶…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <select
          aria-label="依分類篩選"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">全部分類</option>
          {dataset.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="依帳戶篩選"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">全部帳戶</option>
          {dataset.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {/* Transaction List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredTransactions.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">無符合條件的交易紀錄</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTransactions.map((tx) => {
              const acc = accountMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;

              const title =
                tx.type === 'transfer'
                  ? `轉帳：${acc?.name || '?'} → ${toAcc?.name || '?'}`
                  : tx.type === 'adjust'
                    ? `餘額調整：${acc?.name || '?'}`
                    : `${cat?.icon || ''} ${cat?.name || '未分類'}`;

              const signedAmount =
                tx.type === 'expense' ? -tx.amount : tx.type === 'income' ? tx.amount : tx.amount;

              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      {tx.type === 'transfer' && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          不計收支
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {tx.date} ・ {acc?.name || '未知帳戶'}
                      {tx.note ? ` ・ ${tx.note}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-base font-bold tabular-nums ${
                        tx.type === 'transfer'
                          ? 'text-slate-700 dark:text-slate-200'
                          : getPnLTextClass(signedAmount, conv)
                      }`}
                    >
                      {tx.type === 'transfer'
                        ? formatMoney(tx.amount, tx.currency)
                        : formatMoney(signedAmount, tx.currency, { showSign: true })}
                    </span>

                    <button
                      type="button"
                      aria-label="編輯交易"
                      onClick={() => openEditTransaction(tx)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="刪除交易"
                      onClick={() => deleteTransaction(tx.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
