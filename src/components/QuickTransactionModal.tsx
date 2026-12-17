import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { todayIsoDate } from '../lib/defaults';
import { toMajorUnits, toMinorUnits } from '../lib/money';
import type { TransactionType } from '../types/domain';

export const QuickTransactionModal: React.FC = () => {
  const {
    quickAddOpen,
    closeQuickAdd,
    editingTransaction,
    dataset,
    addTransaction,
    updateTransaction,
    upsertAccount,
  } = useApp();

  const activeAccounts = dataset.accounts.filter((a) => !a.archived);
  const expenseCategories = dataset.categories.filter((c) => c.kind === 'expense' && !c.archived);
  const incomeCategories = dataset.categories.filter((c) => c.kind === 'income' && !c.archived);

  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [note, setNote] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const amountRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!quickAddOpen) return;
    setErrorMsg('');

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountInput(String(toMajorUnits(editingTransaction.amount, editingTransaction.currency)));
      setCategoryId(editingTransaction.categoryId || '');
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId || '');
      setDate(editingTransaction.date);
      setNote(editingTransaction.note || '');
      setShowAdvanced(Boolean(editingTransaction.note));
    } else {
      setType('expense');
      setAmountInput('');
      setCategoryId(expenseCategories[0]?.id || '');
      const defaultAcc =
        dataset.settings.lastUsedAccountId &&
        activeAccounts.some((a) => a.id === dataset.settings.lastUsedAccountId)
          ? dataset.settings.lastUsedAccountId
          : activeAccounts[0]?.id || '';
      setAccountId(defaultAcc);
      setToAccountId(activeAccounts.find((a) => a.id !== defaultAcc)?.id || '');
      setDate(todayIsoDate());
      setNote('');
      setShowAdvanced(false);
    }

    const timer = setTimeout(() => {
      amountRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [quickAddOpen, editingTransaction]);

  const visibleCategories = type === 'income' ? incomeCategories : expenseCategories;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setErrorMsg('');
    if (nextType === 'expense') {
      setCategoryId(expenseCategories[0]?.id || '');
    } else if (nextType === 'income') {
      setCategoryId(incomeCategories[0]?.id || '');
    }
  };

  const handleQuickCreateCashAccount = async () => {
    await upsertAccount({
      name: '錢包現金',
      institution: '現金',
      type: 'cash',
      currency: 'TWD',
      openingBalance: 0,
      includeInNetWorth: true,
      horizon: 'short',
      archived: false,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountInput);
    if (!Number.isFinite(numeric) || (type !== 'adjust' && numeric <= 0) || numeric === 0) {
      setErrorMsg('請輸入有效金額（不可為 0）');
      return;
    }

    const selectedAccount =
      activeAccounts.find((a) => a.id === accountId) || activeAccounts[0];
    if (!selectedAccount) {
      setErrorMsg('請先建立至少一個帳戶');
      return;
    }

    if (type === 'transfer') {
      if (!toAccountId || toAccountId === selectedAccount.id) {
        setErrorMsg('轉帳請選擇不同的轉入帳戶');
        return;
      }
    }

    if ((type === 'expense' || type === 'income') && !categoryId) {
      setErrorMsg('請選擇分類');
      return;
    }

    const minorAmount = toMinorUnits(numeric, selectedAccount.currency);

    if (editingTransaction) {
      await updateTransaction({
        ...editingTransaction,
        type,
        amount: minorAmount,
        currency: selectedAccount.currency,
        accountId: selectedAccount.id,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        categoryId: type === 'expense' || type === 'income' ? categoryId : undefined,
        date,
        note: note.trim() || undefined,
      });
    } else {
      await addTransaction({
        type,
        amount: minorAmount,
        currency: selectedAccount.currency,
        accountId: selectedAccount.id,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        categoryId: type === 'expense' || type === 'income' ? categoryId : undefined,
        date,
        note: note.trim() || undefined,
      });
    }

    closeQuickAdd();
  };

  return (
    <Dialog.Root open={quickAddOpen} onOpenChange={(o) => !o && closeQuickAdd()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs" />
        <Dialog.Content className="fixed bottom-0 left-1/2 z-50 w-full max-w-md -translate-x-1/2 rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {editingTransaction ? '編輯紀錄' : '快速記帳'}
            </Dialog.Title>
            <Dialog.Close
              aria-label="關閉記帳視窗"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          {activeAccounts.length === 0 ? (
            <div className="space-y-4 rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/60">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                尚未建立任何帳戶。立即一鍵建立預設「錢包現金」帳戶即可開始記帳！
              </p>
              <button
                type="button"
                onClick={handleQuickCreateCashAccount}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-base font-semibold text-white hover:bg-emerald-700"
              >
                一鍵建立錢包現金帳戶
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Transaction Type Tabs */}
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    ['expense', '支出'],
                    ['income', '收入'],
                    ['transfer', '轉帳'],
                    ['adjust', '餘額調整'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleTypeChange(key)}
                    className={`rounded-lg py-1.5 text-sm font-semibold transition ${
                      type === key
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Required Field 1: Amount (auto-focused) */}
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  金額 *
                  {type === 'adjust' && (
                    <span className="ml-1 text-xs text-slate-500">（正數增加、負數減少）</span>
                  )}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
                    NT$
                  </span>
                  <input
                    ref={amountRef}
                    type="number"
                    step={
                      activeAccounts.find((a) => a.id === accountId)?.currency === 'USD'
                        ? '0.01'
                        : '1'
                    }
                    inputMode="decimal"
                    required
                    placeholder="0"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-14 pr-4 text-2xl font-bold tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Required Field 2: Category (for expense / income) OR Transfer To Account */}
              {(type === 'expense' || type === 'income') && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    分類 *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {visibleCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-sm font-medium transition ${
                          categoryId === cat.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span>{cat.icon}</span>
                        <span>{cat.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {type === 'transfer' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      轉出帳戶 *
                    </label>
                    <select
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {activeAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      轉入帳戶 *
                    </label>
                    <select
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {activeAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Progressive Disclosure: Optional fields collapsed by default */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {showAdvanced ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                  <span>
                    進階欄位（帳戶：{activeAccounts.find((a) => a.id === accountId)?.name || '預設'}
                    ・日期：{date}）
                  </span>
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    {type !== 'transfer' && (
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          帳戶
                        </label>
                        <select
                          value={accountId}
                          onChange={(e) => setAccountId(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                        >
                          {activeAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.currency})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          日期
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          備註
                        </label>
                        <input
                          type="text"
                          placeholder="例如：午餐、發薪"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-3 text-base font-bold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {editingTransaction ? '儲存變更' : '儲存記帳'}
              </button>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
