import React, { useState } from 'react';
import { ShieldCheck, Lock, EyeOff, ArrowRight, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LoginPage: React.FC = () => {
  const { isFirebaseReady, signInWithGoogle, enterLocalMode } = useApp();
  const [pdpaAgreed, setPdpaAgreed] = useState(true);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!pdpaAgreed) {
      setAuthError('請先閱讀並勾選個人資料保護法蒐集告知事項。');
      return;
    }
    setAuthError('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google 登入失敗，請稍後再試。');
    } finally {
      setBusy(false);
    }
  };

  const handleLocalStart = (withSample: boolean) => {
    if (!pdpaAgreed) {
      setAuthError('請先閱讀並勾選個人資料保護法蒐集告知事項。');
      return;
    }
    enterLocalMode(withSample);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-xl font-bold text-emerald-400 dark:bg-emerald-600 dark:text-white">
            W
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">WealthNote</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              免費、無廣告、隱私優先的個人資產管理系統
            </p>
          </div>
        </div>

        {/* Trust & Non-Goal Badges (N1, N2, N5) */}
        <div className="mb-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <ShieldCheck className="mb-1 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <p className="font-semibold text-slate-800 dark:text-slate-200">無廣告無推薦</p>
            <p className="text-slate-500 dark:text-slate-400">不推銷商品、不報明牌</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <Lock className="mb-1 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <p className="font-semibold text-slate-800 dark:text-slate-200">不碰金流密碼</p>
            <p className="text-slate-500 dark:text-slate-400">不索取網銀或券商密碼</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <EyeOff className="mb-1 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <p className="font-semibold text-slate-800 dark:text-slate-200">資料完全私人</p>
            <p className="text-slate-500 dark:text-slate-400">僅本人可讀寫、可匯出刪除</p>
          </div>
        </div>

        {/* PDPA Notice (N10) */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
          <p className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
            《個人資料保護法》告知事項與隱私權聲明（N10）
          </p>
          <p>
            本系統僅於您個人資產記帳與投資績效試算目的範圍內，蒐集並處理您主動輸入之帳戶、收支、交易紀錄及登入帳號識別資訊。資料儲存於您的瀏覽器本機或您個人專屬之 Cloud Firestore 空間，絕不公開、不出售、不與第三方廣告追蹤共享；您可隨時於「設定」匯出 JSON/CSV 或一鍵永久刪除所有資料。
          </p>
          <label className="mt-3 flex cursor-pointer items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={pdpaAgreed}
              onChange={(e) => setPdpaAgreed(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-600"
            />
            <span>我已閱讀並同意上述隱私權聲明與個資告知事項</span>
          </label>
        </div>

        {authError && (
          <div className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          {isFirebaseReady ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-base font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-700"
            >
              <span>{busy ? '登入中…' : '使用 Google 帳號登入（雲端同步）'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              尚未設定 Firebase 環境變數（`.env`），目前可直接透過下方「本機隱私模式」完整體驗所有功能。
            </div>
          )}

          <button
            type="button"
            onClick={() => handleLocalStart(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-base font-bold text-white transition hover:bg-emerald-700"
          >
            <Sparkles className="h-4 w-4" />
            <span>以示範資料快速體驗（本機離線）</span>
          </button>

          <button
            type="button"
            onClick={() => handleLocalStart(false)}
            className="w-full rounded-xl border border-slate-300 bg-white py-3 text-base font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            從空白帳本開始（本機隱私模式）
          </button>
        </div>
      </div>
    </div>
  );
};
