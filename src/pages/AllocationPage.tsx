import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Info } from 'lucide-react';
import { EChartBox } from '../components/EChartBox';
import { useApp } from '../context/AppContext';
import { ALLOCATION_LABELS, validateAllocationTargets } from '../lib/finance';
import { convertToTwd, formatMoney } from '../lib/money';
import type { AllocationCategory } from '../types/domain';

type Dimension = 'class' | 'currency' | 'market' | 'horizon';

const CATEGORIES: AllocationCategory[] = ['stock', 'etf', 'cash', 'bond', 'property', 'other'];

export const AllocationPage: React.FC = () => {
  const {
    dataset,
    allocationReport,
    accountBalances,
    portfolio,
    fxRates,
    saveAllocationTarget,
  } = useApp();

  const [dimension, setDimension] = useState<Dimension>('class');
  const [draftTargets, setDraftTargets] = useState<Record<AllocationCategory, number>>(
    dataset.allocationTarget.targets
  );
  const [driftThreshold, setDriftThreshold] = useState(dataset.allocationTarget.driftThreshold);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setDraftTargets(dataset.allocationTarget.targets);
    setDriftThreshold(dataset.allocationTarget.driftThreshold);
  }, [dataset.allocationTarget]);

  const targetSum = useMemo(
    () => Object.values(draftTargets).reduce((s, v) => s + (Number(v) || 0), 0),
    [draftTargets]
  );

  const isSumValid = validateAllocationTargets(draftTargets);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage('');
    if (!isSumValid) {
      setErrorMsg(`目標配置比例合計必須等於 100%（目前為 ${targetSum.toFixed(1)}%），無法儲存。`);
      return;
    }
    setErrorMsg('');
    await saveAllocationTarget({
      targets: draftTargets,
      driftThreshold: Math.max(1, Number(driftThreshold) || 5),
    });
    setSaveMessage('已更新目標配置比例');
  };

  // Additional dimensions (currency, market, horizon)
  const dimensionBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    if (dimension === 'currency') {
      for (const acc of dataset.accounts) {
        if (acc.archived || !acc.includeInNetWorth) continue;
        const bal = accountBalances[acc.id] ?? acc.openingBalance;
        if (bal <= 0) continue;
        const twd = convertToTwd(bal, acc.currency, fxRates).twd;
        map.set(acc.currency, (map.get(acc.currency) ?? 0) + twd);
      }
      for (const h of portfolio.holdings) {
        if (h.marketValue <= 0) continue;
        const cur = h.market === 'US' ? 'USD' : 'TWD';
        map.set(cur, (map.get(cur) ?? 0) + h.marketValue);
      }
    } else if (dimension === 'market') {
      for (const h of portfolio.holdings) {
        if (h.marketValue <= 0) continue;
        const label = h.market === 'TW' ? '台股市場' : '美股市場';
        map.set(label, (map.get(label) ?? 0) + h.marketValue);
      }
    } else if (dimension === 'horizon') {
      const horizonLabels = { short: '短期 (1年內)', mid: '中期 (1-5年)', long: '長期 (5年以上)' };
      for (const acc of dataset.accounts) {
        if (acc.archived || !acc.includeInNetWorth) continue;
        const bal = accountBalances[acc.id] ?? acc.openingBalance;
        if (bal <= 0) continue;
        const twd = convertToTwd(bal, acc.currency, fxRates).twd;
        const lbl = horizonLabels[acc.horizon];
        map.set(lbl, (map.get(lbl) ?? 0) + twd);
      }
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries()).map(([name, amount]) => ({
      name,
      amount,
      percent: total > 0 ? (amount / total) * 100 : 0,
    }));
  }, [dimension, dataset.accounts, accountBalances, fxRates, portfolio.holdings]);

  const compareChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { data: ['實際比例 %', '目標比例 %'], bottom: 0 },
      grid: { top: 16, right: 16, bottom: 38, left: 48 },
      xAxis: {
        type: 'category',
        data: allocationReport.rows.map((r) => r.label),
        axisLabel: { color: '#64748b' },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#64748b' },
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      },
      series: [
        {
          name: '實際比例 %',
          type: 'bar',
          data: allocationReport.rows.map((r) => Number(r.actualPercent.toFixed(1))),
          itemStyle: { color: '#059669' },
        },
        {
          name: '目標比例 %',
          type: 'bar',
          data: allocationReport.rows.map((r) => r.targetPercent),
          itemStyle: { color: '#94a3b8' },
        },
      ],
    }),
    [allocationReport.rows]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">資產配置與再平衡</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            總資產規模 {formatMoney(allocationReport.totalGrossAssets)}（依各類別比例計算應調整金額）
          </p>
        </div>
        <div className="flex rounded-xl bg-slate-200/70 p-1 text-sm dark:bg-slate-800">
          {(
            [
              ['class', '資產類別'],
              ['currency', '幣別'],
              ['market', '台/美市場'],
              ['horizon', '短/中/長期'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setDimension(k)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                dimension === k
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Non-goal / Neutrality Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          再平衡計算僅依您設定之目標比例輸出各類別需增減的金額，不提供個股推薦、買賣建議或投資顧問服務（N1 / N3）。
        </span>
      </div>

      {dimension !== 'class' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-lg font-bold">
            {dimension === 'currency'
              ? '幣別配置分布'
              : dimension === 'market'
                ? '市場別配置（台股 / 美股）'
                : '資金期限配置（短期 / 中期 / 長期）'}
          </h3>
          {dimensionBreakdown.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">目前無該維度的正資產數據</p>
          ) : (
            <div className="space-y-3">
              {dimensionBreakdown.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{item.name}</span>
                    <span className="tabular-nums font-semibold">
                      {formatMoney(item.amount)}（{item.percent.toFixed(1)}%）
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, item.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Chart + Rebalance Table */}
          <div className="space-y-5 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-2 text-base font-bold">實際配置 vs 目標配置</h3>
              <EChartBox option={compareChartOption} height={240} />
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                  <tr>
                    <th className="px-4 py-3">資產類別</th>
                    <th className="px-4 py-3 text-right">目前市值</th>
                    <th className="px-4 py-3 text-right">實際 %</th>
                    <th className="px-4 py-3 text-right">目標 %</th>
                    <th className="px-4 py-3 text-right">偏離 (百分點)</th>
                    <th className="px-4 py-3 text-right">再平衡建議金額</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allocationReport.rows.map((row) => (
                    <tr key={row.category}>
                      <td className="px-4 py-3 font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>{row.label}</span>
                          {row.isOverThreshold && (
                            <AlertTriangle
                              aria-label="偏離超過門檻"
                              className="h-4 w-4 text-amber-500"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatMoney(row.actualAmount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.actualPercent.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.targetPercent.toFixed(1)}%
                      </td>
                      <td
                        className={`px-4 py-3 text-right tabular-nums font-medium ${
                          row.isOverThreshold ? 'text-amber-600 dark:text-amber-400' : ''
                        }`}
                      >
                        {row.driftPp > 0 ? '+' : ''}
                        {row.driftPp.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">
                        {row.rebalanceAmount === 0
                          ? '符合目標'
                          : row.rebalanceAmount > 0
                            ? `應買入 ${formatMoney(row.rebalanceAmount)}`
                            : `應賣出 ${formatMoney(Math.abs(row.rebalanceAmount))}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Target Editor Form */}
          <form
            onSubmit={handleSaveTargets}
            className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="text-base font-bold">設定目標配置比例</h3>

            <div className="space-y-3">
              {CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-3">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {ALLOCATION_LABELS[cat]}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={draftTargets[cat]}
                      onChange={(e) => {
                        setSaveMessage('');
                        setDraftTargets((prev) => ({
                          ...prev,
                          [cat]: Number(e.target.value) || 0,
                        }));
                      }}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                    />
                    <span className="text-sm text-slate-500">%</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
              <span>比例合計</span>
              <span
                className={`font-bold tabular-nums ${
                  isSumValid ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {targetSum.toFixed(1)}% / 100%
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                偏離提醒門檻（百分點）
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={driftThreshold}
                onChange={(e) => setDriftThreshold(Number(e.target.value) || 5)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {errorMsg}
              </p>
            )}
            {saveMessage && (
              <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-4 w-4" />
                <span>{saveMessage}</span>
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              儲存目標配置
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
