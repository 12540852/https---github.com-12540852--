import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Download,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CategoryKind } from '../types/domain';

export const SettingsPage: React.FC = () => {
  const {
    dataset,
    mode,
    updateSettings,
    upsertCategory,
    archiveCategory,
    exportJson,
    exportTransactionsCsv,
    loadSampleData,
    deleteAllDataAndAccount,
    logout,
  } = useApp();

  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🏷️');
  const [newCatKind, setNewCatKind] = useState<CategoryKind>('expense');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const usedCategoryIds = new Set(
    dataset.transactions.map((t) => t.categoryId).filter(Boolean) as string[]
  );

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await upsertCategory({
      name: newCatName.trim(),
      icon: newCatIcon || '🏷️',
      kind: newCatKind,
      order: dataset.categories.length + 1,
      archived: false,
    });
    setNewCatName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">設定與隱私管理</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          管理收支分類、顯示偏好、資料匯出與帳號刪除（N6 / N10）
        </p>
      </div>

      {/* Preferences: Theme & TW/Intl PnL Colors */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-1.5 block text-sm font-bold">深淺色主題</label>
          <select
            value={dataset.settings.theme}
            onChange={(e) =>
              updateSettings({ theme: e.target.value as 'system' | 'light' | 'dark' })
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="system">跟隨系統設定</option>
            <option value="light">淺色模式</option>
            <option value="dark">深色模式</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold">漲跌 / 損益色彩慣例</label>
          <select
            value={dataset.settings.colorConvention}
            onChange={(e) =>
              updateSettings({ colorConvention: e.target.value as 'tw' | 'intl' })
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="tw">台股習慣（紅漲綠跌）</option>
            <option value="intl">國際習慣（綠漲紅跌）</option>
          </select>
        </div>
      </section>

      {/* Category Management (F1: cannot delete used categories, can archive/rename) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="text-lg font-bold">收支分類管理</h3>
          <p className="text-xs text-slate-500">
            可新增、改名或封存分類；已有交易使用的分類不可刪除，可封存以保留歷史報表完整性。
          </p>
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
          <select
            value={newCatKind}
            onChange={(e) => setNewCatKind(e.target.value as CategoryKind)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="expense">支出分類</option>
            <option value="income">收入分類</option>
          </select>
          <input
            type="text"
            maxLength={4}
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="w-16 rounded-xl border border-slate-300 px-2 py-2 text-center text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="text"
            required
            placeholder="輸入分類名稱"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>新增</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {dataset.categories.map((cat) => {
            const isUsed = usedCategoryIds.has(cat.id);
            return (
              <div
                key={cat.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span>{cat.icon}</span>
                  <span className={cat.archived ? 'line-through text-slate-400' : 'font-medium'}>
                    {cat.name}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500 dark:bg-slate-800">
                    {cat.kind === 'expense' ? '支出' : '收入'}
                  </span>
                  {isUsed && <span className="text-[11px] text-slate-400">使用中</span>}
                </div>
                <button
                  type="button"
                  onClick={() => archiveCategory(cat.id, !cat.archived)}
                  title={cat.archived ? '啟用分類' : '封存分類'}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {cat.archived ? (
                    <ArchiveRestore className="h-4 w-4" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Data Export & Account Deletion (N6) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-lg font-bold">資料自主權：匯出與刪除（N6）</h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportJson}
            className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>匯出完整備份 (JSON)</span>
          </button>
          <button
            type="button"
            onClick={exportTransactionsCsv}
            className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>匯出收支明細 (CSV)</span>
          </button>
          {mode === 'local' && (
            <button
              type="button"
              onClick={loadSampleData}
              className="flex items-center gap-2 rounded-xl border border-emerald-300 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
            >
              <Sparkles className="h-4 w-4" />
              <span>重置為示範資料</span>
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>登出 / 返回登入頁</span>
          </button>
        </div>

        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-2 rounded-xl border border-rose-300 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
              <span>一鍵刪除帳號及全部資料</span>
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/40">
              <p className="text-sm font-bold text-rose-800 dark:text-rose-200">
                確定要永久刪除所有帳戶、交易與投資紀錄嗎？此動作無法復原。
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => deleteAllDataAndAccount()}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700"
                >
                  確認永久刪除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
