import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Info,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { EChartBox } from '../components/EChartBox';
import { useApp } from '../context/AppContext';
import { ACCOUNT_TYPE_LABELS, ALLOCATION_LABELS } from '../lib/finance';
import { formatMoney, formatPercent, getPnLTextClass } from '../lib/money';
import type { AccountType } from '../types/domain';

type RangeKey = '1m' | '6m' | '1y' | 'all';

export const DashboardPage: React.FC = () => {
  const {
    dataset,
    netWorth,
    monthlyReport,
    allocationReport,
    portfolio,
    openQuickAdd,
    dismissOnboarding,
    loadSampleData,
  } = useApp();
  const [range, setRange] = useState<RangeKey>('6m');

  const conv = dataset.settings.colorConvention;

  // Filter net worth snapshots by selected range (1M / 6M / 1Y / All)
  const filteredSnapshots = useMemo(() => {
    const snaps = dataset.snapshots;
    if (snaps.length === 0) return [];
    if (range === 'all') return snaps;
    const days = range === '1m' ? 31 : range === '6m' ? 183 : 365;
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    return snaps.filter((s) => s.date >= cutoff);
  }, [dataset.snapshots, range]);

  // Month-over-month net worth comparison
  const momDelta = useMemo(() => {
    const snaps = dataset.snapshots;
    if (snaps.length < 2) return null;
    const targetCutoff = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
    const prevSnap =
      [...snaps].reverse().find((s) => s.date <= targetCutoff) ?? snaps[0];
    if (!prevSnap || prevSnap.date === snaps[snaps.length - 1].date) return null;
    const diff = netWorth.netWorth - prevSnap.netWorth;
    const rate = prevSnap.netWorth !== 0 ? diff / Math.abs(prevSnap.netWorth) : 0;
    return { diff, rate };
  }, [dataset.snapshots, netWorth.netWorth]);

  const trendOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { top: 12, right: 16, bottom: 24, left: 56 },
      xAxis: {
        type: 'category',
        data: filteredSnapshots.map((s) => s.date.slice(5)),
        axisLabel: { color: '#64748b', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: '#64748b',
          fontSize: 11,
          formatter: (val: number) => `${Math.round(val / 10000)}萬`,
        },
        splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.2)' } },
      },
      series: [
        {
          name: '淨資產',
          type: 'line',
          smooth: true,
          data: filteredSnapshots.map((s) => s.netWorth),
          lineStyle: { width: 3, color: '#059669' },
          itemStyle: { color: '#059669' },
          areaStyle: { color: 'rgba(16, 185, 129, 0.12)' },
        },
      ],
    }),
    [filteredSnapshots]
  );

  const allocationPieOption = useMemo(() => {
    const data = allocationReport.rows
      .filter((r) => r.actualAmount > 0)
      .map((r) => ({ name: r.label, value: r.actualAmount }));
    return {
      tooltip: { trigger: 'item', formatter: '{b}: NT${c} ({d}%)' },
      series: [
        {
          name: '資產配置',
          type: 'pie',
          radius: ['52%', '78%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: data.length > 0 ? data : [{ name: '尚無資產', value: 1 }],
        },
      ],
    };
  }, [allocationReport.rows]);

  // Onboarding checklist steps (3 steps, skippable)
  const hasAccounts = dataset.accounts.length > 0;
  const hasTransactions = dataset.transactions.length > 0;
  const hasCustomTarget =
    dataset.allocationTarget.targets.stock + dataset.allocationTarget.targets.etf > 0;
  const showOnboarding =
    !dataset.onboardingDismissed && (!hasAccounts || !hasTransactions);

  const nonZeroTypes = Object.entries(netWorth.byAccountType).filter(
    ([, val]) => (val ?? 0) !== 0
  ) as Array<[AccountType, number]>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">資產總覽</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            一頁掌握淨資產、本月收支與配置比例
          </p>
        </div>
        <button
          type="button"
          onClick={openQuickAdd}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          ＋ 快速記帳
        </button>
      </div>

      {/* Strictly 4 Cards on Home Dashboard (N7: 首頁最多 4 張卡片) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Card 1: 淨資產與走勢 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">淨資產（TWD）</p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(netWorth.netWorth)}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                {momDelta ? (
                  <span className={`font-semibold tabular-nums ${getPnLTextClass(momDelta.diff, conv)}`}>
                    較上月 {formatMoney(momDelta.diff, 'TWD', { showSign: true })} (
                    {formatPercent(momDelta.rate, { showSign: true })})
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">累積 2 日以上快照後顯示月變化</span>
                )}
              </div>
            </div>

            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-medium dark:bg-slate-800">
              {(
                [
                  ['1m', '1月'],
                  ['6m', '6月'],
                  ['1y', '1年'],
                  ['all', '全部'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRange(k)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    range === k
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">總資產</span>
              <p className="font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(netWorth.totalAssets)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400">總負債</span>
              <p className="font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(netWorth.totalLiabilities)}
              </p>
            </div>
          </div>

          {nonZeroTypes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {nonZeroTypes.map(([type, amt]) => (
                <span
                  key={type}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {ACCOUNT_TYPE_LABELS[type]}：{formatMoney(amt)}
                </span>
              ))}
            </div>
          )}

          {filteredSnapshots.length > 0 ? (
            <div className="mt-3">
              <EChartBox option={trendOption} height={190} />
            </div>
          ) : (
            <p className="mt-6 text-center text-sm text-slate-400">新增帳戶或交易後自動產生淨值走勢</p>
          )}
        </section>

        {/* Card 2: 本月收支 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-lg font-bold">本月收支（{monthlyReport.month}）</h3>
            </div>
            <Link
              to="/transactions"
              className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <span>明細與月報</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">收入</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(monthlyReport.income, conv)}`}>
                {formatMoney(monthlyReport.income)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">支出</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(-monthlyReport.expense, conv)}`}>
                {formatMoney(monthlyReport.expense)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">結餘</p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${getPnLTextClass(monthlyReport.balance, conv)}`}>
                {formatMoney(monthlyReport.balance, 'TWD', { showSign: true })}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
              <span>本月支出分類排行</span>
              <span className="text-xs font-normal text-slate-500">轉帳不計入收支</span>
            </div>
            {monthlyReport.expenseByCategory.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">本月尚無支出紀錄</p>
            ) : (
              monthlyReport.expenseByCategory.slice(0, 4).map((item) => (
                <div key={item.categoryId} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{item.categoryName}</span>
                    <span className="tabular-nums font-medium">
                      {formatMoney(item.amount)}（{(item.ratio * 100).toFixed(1)}%）
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, item.ratio * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Card 3: 資產配置 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">資產配置比例</h3>
            <Link
              to="/allocation"
              className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <span>目標與再平衡</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <EChartBox option={allocationPieOption} height={190} />
            <div className="space-y-2 text-sm">
              {allocationReport.rows
                .filter((r) => r.actualAmount > 0 || r.targetPercent > 0)
                .map((row) => (
                  <div key={row.category} className="flex items-center justify-between">
                    <span className="text-slate-700 dark:text-slate-300">
                      {ALLOCATION_LABELS[row.category]}
                    </span>
                    <span className="tabular-nums font-medium">
                      {row.actualPercent.toFixed(1)}%
                      <span className="ml-1 text-xs text-slate-400">/ {row.targetPercent}%</span>
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* Card 4: 提醒與引導 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-lg font-bold">狀態提醒與摘要</h3>
            </div>
            <Link
              to="/portfolio"
              className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <span>投資績效</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            {showOnboarding && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/40">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    3 步驟開始使用 WealthNote
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={loadSampleData}
                      className="text-xs font-semibold text-emerald-700 underline dark:text-emerald-300"
                    >
                      載入示範資料
                    </button>
                    <button
                      type="button"
                      onClick={dismissOnboarding}
                      className="text-xs text-slate-500 hover:underline"
                    >
                      跳過
                    </button>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs">
                  <li className="flex items-center gap-2">
                    {hasAccounts ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-400" />}
                    <Link to="/accounts" className="hover:underline">1. 建立銀行／現金／證券帳戶</Link>
                  </li>
                  <li className="flex items-center gap-2">
                    {hasTransactions ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-400" />}
                    <button type="button" onClick={openQuickAdd} className="hover:underline">2. 點擊右下角「＋」記第一筆收支</button>
                  </li>
                  <li className="flex items-center gap-2">
                    {hasCustomTarget ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-400" />}
                    <Link to="/allocation" className="hover:underline">3. 設定目標資產配置比例</Link>
                  </li>
                </ul>
              </div>
            )}

            {allocationReport.hasDriftAlert && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">資產配置偏離提醒</p>
                  <p className="text-xs">
                    目前最大偏離達 {allocationReport.maxAbsDriftPp.toFixed(1)} 個百分點（門檻{' '}
                    {dataset.allocationTarget.driftThreshold}%），請前往配置頁檢視再平衡金額。
                  </p>
                </div>
              </div>
            )}

            {portfolio.hasAnyStalePrice && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">市場報價可能過期（N4）</p>
                  <p className="text-xs">部分持股收盤價距今超過 1 個交易日，請至投資頁確認資料日期。</p>
                </div>
              </div>
            )}

            {netWorth.fxRatesUsed.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="text-xs">
                  <p className="font-semibold">外幣換算匯率參考</p>
                  {netWorth.fxRatesUsed.map((fx) => (
                    <p key={fx.pair}>
                      {fx.pair} = {fx.rate}（日期：{fx.rateDate || '缺少匯率'}）
                    </p>
                  ))}
                </div>
              </div>
            )}

            {portfolio.holdings.length > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">投資組合總市值 / 總報酬</p>
                  <p className="font-bold tabular-nums">{formatMoney(portfolio.totalMarketValue)}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold tabular-nums ${getPnLTextClass(portfolio.totalReturnAmount, conv)}`}>
                    {formatMoney(portfolio.totalReturnAmount, 'TWD', { showSign: true })}
                  </p>
                  <p className="text-xs text-slate-500">
                    XIRR：{portfolio.portfolioXirr !== null ? formatPercent(portfolio.portfolioXirr, { showSign: true }) : '—'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
