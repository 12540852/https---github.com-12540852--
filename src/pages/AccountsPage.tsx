import React, { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Plus, Scale, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { todayIsoDate } from '../lib/defaults';
import { ACCOUNT_TYPE_LABELS, isLiabilityAccount } from '../lib/finance';
import { convertToTwd, formatMoney, toMajorUnits, toMinorUnits } from '../lib/money';
import type { Account, AccountType, AllocationCategory, CurrencyCode, Horizon } from '../types/domain';

const HORIZON_LABELS: Record<Horizon, string> = {
  short: '短期 (1年內)',
  mid: '中期 (1-5年)',
  long: '長期 (5年以上)',
};

export const AccountsPage: React.FC = () => {
  const {
    dataset,
    accountBalances,
    fxRates,
    upsertAccount,
    archiveAccount,
    addTransaction,
    upsertManualAsset,
    deleteManualAsset,
  } = useApp();

  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [currency, setCurrency] = useState<CurrencyCode>('TWD');
  const [openingMajor, setOpeningMajor] = useState('0');
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);
  const [horizon, setHorizon] = useState<Horizon>('short');

  // Balance adjustment state
  const [adjustingAccount, setAdjustingAccount] = useState<Account | null>(null);
  const [actualBalanceMajor, setActualBalanceMajor] = useState('');

  // Manual asset form state
  const [showAssetForm, setShowAssetForm] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<'property' | 'insurance' | 'other'>('property');
  const [assetValueMajor, setAssetValueMajor] = useState('');
  const [assetDate, setAssetDate] = useState(todayIsoDate());

  const groupedAccounts = useMemo(() => {
    const list = dataset.accounts.filter((a) => (showArchived ? true : !a.archived));
    const groups = new Map<AccountType, Account[]>();
    for (const acc of list) {
      const arr = groups.get(acc.type) ?? [];
      arr.push(acc);
      groups.set(acc.type, arr);
    }
    return Array.from(groups.entries());
  }, [dataset.accounts, showArchived]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const rawVal = Number(openingMajor) || 0;
    const signedVal = isLiabilityAccount(type) && rawVal > 0 ? -rawVal : rawVal;
    await upsertAccount({
      name: name.trim(),
      institution: institution.trim() || '自行管理',
      type,
      currency,
      openingBalance: toMinorUnits(signedVal, currency),
      includeInNetWorth,
      horizon,
      archived: false,
    });
    setName('');
    setInstitution('');
    setOpeningMajor('0');
    setShowForm(false);
  };

  const handleBalanceAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingAccount) return;
    const targetMajor = Number(actualBalanceMajor);
    if (!Number.isFinite(targetMajor)) return;

    const currentMinor = accountBalances[adjustingAccount.id] ?? adjustingAccount.openingBalance;
    const targetMinor = toMinorUnits(targetMajor, adjustingAccount.currency);
    const delta = targetMinor - currentMinor;
    if (delta === 0) {
      setAdjustingAccount(null);
      return;
    }

    await addTransaction({
      type: 'adjust',
      amount: delta,
      currency: adjustingAccount.currency,
      accountId: adjustingAccount.id,
      date: todayIsoDate(),
      note: `餘額調整為 ${targetMajor}`,
    });
    setAdjustingAccount(null);
    setActualBalanceMajor('');
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(assetValueMajor);
    if (!assetName.trim() || !Number.isFinite(val) || val < 0) return;
    const assetClass: AllocationCategory = assetType === 'property' ? 'property' : 'other';
    await upsertManualAsset({
      name: assetName.trim(),
      type: assetType,
      value: toMinorUnits(val, 'TWD'),
      currency: 'TWD',
      valuedAt: assetDate,
      assetClass,
      horizon: 'long',
    });
    setAssetName('');
    setAssetValueMajor('');
    setShowAssetForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">帳戶與手動資產管理</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            目前共 {dataset.accounts.filter((a) => !a.archived).length} 個使用中帳戶（依類型分組與小計）
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {showArchived ? '隱藏已封存' : '顯示已封存'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>新增帳戶</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreateAccount}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              帳戶名稱 *
            </label>
            <input
              type="text"
              required
              placeholder="例如：Richart 活存"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              金融機構（自由輸入）
            </label>
            <input
              type="text"
              placeholder="例如：台新銀行"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              帳戶類型
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              幣別
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="TWD">TWD 新台幣</option>
              <option value="USD">USD 美元</option>
              <option value="JPY">JPY 日圓</option>
              <option value="EUR">EUR 歐元</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              期初餘額（{currency}）
            </label>
            <input
              type="number"
              step={currency === 'USD' || currency === 'EUR' ? '0.01' : '1'}
              value={openingMajor}
              onChange={(e) => setOpeningMajor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              資金期限標記
            </label>
            <select
              value={horizon}
              onChange={(e) => setHorizon(e.target.value as Horizon)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {Object.entries(HORIZON_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between sm:col-span-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeInNetWorth}
                onChange={(e) => setIncludeInNetWorth(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span>計入淨資產統計</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                儲存帳戶
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Balance Adjust Inline Modal */}
      {adjustingAccount && (
        <form
          onSubmit={handleBalanceAdjust}
          className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40"
        >
          <div>
            <p className="font-bold text-emerald-900 dark:text-emerald-200">
              餘額調整：{adjustingAccount.name}（目前{' '}
              {formatMoney(
                accountBalances[adjustingAccount.id] ?? adjustingAccount.openingBalance,
                adjustingAccount.currency
              )}
              ）
            </p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
              系統將自動新增一筆「餘額調整」交易保留差異紀錄，不影響每月收支報表。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step={adjustingAccount.currency === 'USD' ? '0.01' : '1'}
              required
              placeholder="輸入實際餘額"
              value={actualBalanceMajor}
              onChange={(e) => setActualBalanceMajor(e.target.value)}
              className="w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              確認調整
            </button>
            <button
              type="button"
              onClick={() => setAdjustingAccount(null)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              取消
            </button>
          </div>
        </form>
      )}

      {/* Grouped Accounts */}
      {groupedAccounts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
          尚無帳戶，點擊右上角「＋ 新增帳戶」開始整合您的銀行與券商。
        </div>
      ) : (
        <div className="space-y-4">
          {groupedAccounts.map(([accType, items]) => {
            const groupTotalTwd = items.reduce((sum, acc) => {
              const bal = accountBalances[acc.id] ?? acc.openingBalance;
              return sum + convertToTwd(bal, acc.currency, fxRates).twd;
            }, 0);

            return (
              <section
                key={accType}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <h3 className="font-bold text-slate-800 dark:text-slate-100">
                    {ACCOUNT_TYPE_LABELS[accType]}（{items.length}）
                  </h3>
                  <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">
                    小計 {formatMoney(groupTotalTwd)}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((acc) => {
                    const bal = accountBalances[acc.id] ?? acc.openingBalance;
                    const twdConv = convertToTwd(bal, acc.currency, fxRates);
                    return (
                      <li
                        key={acc.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">{acc.name}</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {HORIZON_LABELS[acc.horizon]}
                            </span>
                            {acc.archived && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                                已封存
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {acc.institution} ・ {acc.currency}
                            {!acc.includeInNetWorth && ' ・ 不計入淨資產'}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="font-bold tabular-nums">{formatMoney(bal, acc.currency)}</p>
                            {acc.currency !== 'TWD' && (
                              <p className="text-xs tabular-nums text-slate-500">
                                ≈ {formatMoney(twdConv.twd)}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            title="餘額調整"
                            onClick={() => {
                              setAdjustingAccount(acc);
                              setActualBalanceMajor(String(toMajorUnits(bal, acc.currency)));
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Scale className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title={acc.archived ? '解除封存' : '封存帳戶'}
                            onClick={() => archiveAccount(acc.id, !acc.archived)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {acc.archived ? (
                              <ArchiveRestore className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Manual Valued Assets (Property, Insurance, Other) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">不動產／保險／手動估值資產</h3>
            <p className="text-xs text-slate-500">無公開市場報價之資產，可自行記錄估值日期</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAssetForm((v) => !v)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            ＋ 新增估值資產
          </button>
        </div>

        {showAssetForm && (
          <form onSubmit={handleCreateAsset} className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="資產名稱（例如：自住房屋）"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as 'property' | 'insurance' | 'other')}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="property">不動產</option>
              <option value="insurance">儲蓄型保險</option>
              <option value="other">其他資產</option>
            </select>
            <input
              type="number"
              required
              placeholder="目前估值 (TWD)"
              value={assetValueMajor}
              onChange={(e) => setAssetValueMajor(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={assetDate}
                onChange={(e) => setAssetDate(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
              >
                儲存
              </button>
            </div>
          </form>
        )}

        {dataset.manualAssets.length === 0 ? (
          <p className="text-sm text-slate-400">尚無手動估值資產</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {dataset.manualAssets.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-semibold">{a.name}</span>
                  <span className="ml-2 text-xs text-slate-500">估值日：{a.valuedAt}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold tabular-nums">{formatMoney(a.value, a.currency)}</span>
                  <button
                    type="button"
                    aria-label="刪除資產"
                    onClick={() => deleteManualAsset(a.id)}
                    className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
