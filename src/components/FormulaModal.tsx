import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Calculator, X, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const FormulaModal: React.FC = () => {
  const { activeFormula, setActiveFormula } = useApp();

  return (
    <Dialog.Root open={Boolean(activeFormula)} onOpenChange={(o) => !o && setActiveFormula(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <Dialog.Title className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {activeFormula?.title}
              </Dialog.Title>
            </div>
            <Dialog.Close
              aria-label="關閉公式說明"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          {activeFormula && (
            <div className="mt-4 space-y-4 text-sm">
              <div className="rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                {activeFormula.formula}
              </div>

              {activeFormula.isStalePrice && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>價格可能過期：距離報價日已超過 1 個交易日，請確認市場開市或更新報價。</span>
                </div>
              )}

              <div>
                <h4 className="mb-2 font-semibold text-slate-800 dark:text-slate-200">
                  計算明細（共 {activeFormula.tradeCount} 筆交易紀錄）
                </h4>
                <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {activeFormula.steps.map((step, i) => (
                    <li key={i} className="text-slate-700 dark:text-slate-300">
                      • {step}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>報價來源：{activeFormula.priceSource || '尚無公開報價（採最近成交價）'}</span>
                <span>資料日期：{activeFormula.priceDate || '—'}</span>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
