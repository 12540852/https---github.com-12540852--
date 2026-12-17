import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import type {
  Account,
  AllocationTarget,
  Category,
  FxRate,
  ManualAsset,
  MarketPrice,
  NetWorthSnapshot,
  Trade,
  Transaction,
  UserSettings,
} from '../types/domain';
import {
  DEFAULT_FX_RATES,
  DEFAULT_MARKET_PRICES,
  createEmptyDataset,
  createSampleDataset,
  todayIsoDate,
  type UserDataset,
} from '../lib/defaults';
import {
  calculateAccountBalances,
  calculateAllocation,
  calculateMonthlyReport,
  calculateNetWorth,
  type AllocationReport,
  type MonthlyReport,
  type NetWorthResult,
} from '../lib/finance';
import { getFirebaseClients, isFirebaseConfigured } from '../lib/firebase';
import { calculatePortfolio, type FormulaTrace, type PortfolioSummary } from '../lib/portfolio';
import {
  clearLocalDataset,
  deleteAllFirebaseUserData,
  deleteDocFromFirebase,
  deleteTransactionFromFirebase,
  loadFirebaseDataset,
  loadFirebaseMarketData,
  loadLocalDataset,
  saveLocalDataset,
  syncDocToFirebase,
  syncTransactionToFirebase,
} from '../lib/storage';

export type AuthMode = 'local' | 'firebase' | null;

interface AppContextValue {
  mode: AuthMode;
  firebaseUser: User | null;
  isFirebaseReady: boolean;
  isLoading: boolean;
  isOnline: boolean;
  dataset: UserDataset;
  marketPrices: Record<string, MarketPrice>;
  fxRates: Record<string, FxRate>;
  accountBalances: Record<string, number>;
  portfolio: PortfolioSummary;
  netWorth: NetWorthResult;
  monthlyReport: MonthlyReport;
  allocationReport: AllocationReport;
  quickAddOpen: boolean;
  editingTransaction: Transaction | null;
  activeFormula: FormulaTrace | null;
  setActiveFormula: (trace: FormulaTrace | null) => void;
  openQuickAdd: () => void;
  openEditTransaction: (tx: Transaction) => void;
  closeQuickAdd: () => void;
  enterLocalMode: (useSample: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  loadSampleData: () => void;
  dismissOnboarding: () => void;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  upsertAccount: (account: Omit<Account, 'id'> & { id?: string }) => Promise<void>;
  archiveAccount: (accountId: string, archived: boolean) => Promise<void>;
  upsertCategory: (category: Omit<Category, 'id'> & { id?: string }) => Promise<void>;
  archiveCategory: (categoryId: string, archived: boolean) => Promise<void>;
  addTrade: (trade: Omit<Trade, 'id'>) => Promise<void>;
  deleteTrade: (tradeId: string) => Promise<void>;
  upsertManualAsset: (asset: Omit<ManualAsset, 'id'> & { id?: string }) => Promise<void>;
  deleteManualAsset: (assetId: string) => Promise<void>;
  saveAllocationTarget: (target: AllocationTarget) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  updateCustomMarketPrice: (symbol: string, name: string, close: number, priceDate: string) => void;
  exportJson: () => void;
  exportTransactionsCsv: () => void;
  deleteAllDataAndAccount: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<AuthMode>(() => {
    const existing = loadLocalDataset();
    return existing ? 'local' : null;
  });
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isFirebaseConfigured);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [dataset, setDataset] = useState<UserDataset>(() => {
    return loadLocalDataset() ?? createEmptyDataset();
  });

  const [marketPrices, setMarketPrices] = useState<Record<string, MarketPrice>>(DEFAULT_MARKET_PRICES);
  const [fxRates, setFxRates] = useState<Record<string, FxRate>>(DEFAULT_FX_RATES);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [activeFormula, setActiveFormula] = useState<FormulaTrace | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Theme management (N7: follow system or user override)
  useEffect(() => {
    const root = document.documentElement;
    const theme = dataset.settings.theme;
    const apply = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
    };
    apply();
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [dataset.settings.theme]);

  // Firebase Auth listener
  useEffect(() => {
    const clients = getFirebaseClients();
    if (!clients) {
      setIsLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(clients.auth, async (user) => {
      if (user) {
        setFirebaseUser(user);
        setMode('firebase');
        setIsLoading(true);
        try {
          const loaded = await loadFirebaseDataset(user.uid, user.displayName || '使用者');
          setDataset(loaded);
          const symbols = loaded.trades.map((t) => t.symbol);
          const mkt = await loadFirebaseMarketData(symbols);
          if (Object.keys(mkt.marketPrices).length > 0) {
            setMarketPrices((prev) => ({ ...prev, ...mkt.marketPrices }));
          }
          if (Object.keys(mkt.fxRates).length > 0) {
            setFxRates((prev) => ({ ...prev, ...mkt.fxRates }));
          }
        } finally {
          setIsLoading(false);
        }
      } else {
        setFirebaseUser(null);
        const local = loadLocalDataset();
        if (local) {
          setDataset(local);
          setMode('local');
        } else {
          setMode(null);
        }
        setIsLoading(false);
      }
    });

    return () => unsub();
  }, []);

  // Persist local dataset automatically
  useEffect(() => {
    if (mode === 'local') {
      saveLocalDataset(dataset);
    }
  }, [dataset, mode]);

  const today = todayIsoDate();
  const currentMonth = today.slice(0, 7);

  const accountBalances = useMemo(
    () => calculateAccountBalances(dataset.accounts, dataset.transactions),
    [dataset.accounts, dataset.transactions]
  );

  const portfolio = useMemo(
    () => calculatePortfolio(dataset.trades, marketPrices, fxRates, today),
    [dataset.trades, marketPrices, fxRates, today]
  );

  const netWorth = useMemo(
    () =>
      calculateNetWorth({
        accounts: dataset.accounts,
        transactions: dataset.transactions,
        trades: dataset.trades,
        manualAssets: dataset.manualAssets,
        marketPrices,
        fxRates,
        asOfDate: today,
      }),
    [dataset.accounts, dataset.transactions, dataset.trades, dataset.manualAssets, marketPrices, fxRates, today]
  );

  const monthlyReport = useMemo(
    () => calculateMonthlyReport(dataset.transactions, dataset.categories, currentMonth, fxRates),
    [dataset.transactions, dataset.categories, currentMonth, fxRates]
  );

  const allocationReport = useMemo(
    () => calculateAllocation(netWorth.byClass, dataset.allocationTarget),
    [netWorth.byClass, dataset.allocationTarget]
  );

  // Maintain daily snapshot for today (F2)
  useEffect(() => {
    if (!mode) return;
    if (
      dataset.accounts.length === 0 &&
      dataset.trades.length === 0 &&
      dataset.manualAssets.length === 0
    ) {
      return;
    }

    const existingToday = dataset.snapshots.find((s) => s.date === today);
    if (
      existingToday &&
      existingToday.netWorth === netWorth.netWorth &&
      existingToday.assets === netWorth.totalAssets &&
      existingToday.liabilities === netWorth.totalLiabilities
    ) {
      return;
    }

    const todaySnapshot: NetWorthSnapshot = {
      date: today,
      netWorth: netWorth.netWorth,
      assets: netWorth.totalAssets,
      liabilities: netWorth.totalLiabilities,
      byClass: netWorth.byClass,
    };

    setDataset((prev) => {
      const filtered = prev.snapshots.filter((s) => s.date !== today);
      return {
        ...prev,
        snapshots: [...filtered, todaySnapshot].sort((a, b) => a.date.localeCompare(b.date)),
      };
    });

    if (mode === 'firebase' && firebaseUser) {
      syncDocToFirebase(firebaseUser.uid, 'snapshots', today, todaySnapshot).catch(() => {});
    }
  }, [
    mode,
    firebaseUser,
    today,
    netWorth.netWorth,
    netWorth.totalAssets,
    netWorth.totalLiabilities,
    netWorth.byClass,
    dataset.accounts.length,
    dataset.trades.length,
    dataset.manualAssets.length,
    dataset.snapshots,
  ]);

  const enterLocalMode = useCallback((useSample: boolean) => {
    const next = useSample ? createSampleDataset() : createEmptyDataset('本機使用者');
    saveLocalDataset(next);
    setDataset(next);
    setMode('local');
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const clients = getFirebaseClients();
    if (!clients) {
      throw new Error('尚未設定 Firebase 環境變數，請先設定 .env 或使用本機隱私模式。');
    }
    await signInWithPopup(clients.auth, clients.googleProvider);
  }, []);

  const logout = useCallback(async () => {
    if (mode === 'firebase') {
      const clients = getFirebaseClients();
      if (clients) await signOut(clients.auth);
    }
    setMode(null);
  }, [mode]);

  const loadSampleData = useCallback(() => {
    const sample = createSampleDataset();
    setDataset(sample);
    if (mode === 'local') saveLocalDataset(sample);
  }, [mode]);

  const dismissOnboarding = useCallback(() => {
    setDataset((prev) => ({ ...prev, onboardingDismissed: true }));
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      setDataset((prev) => {
        const nextSettings = { ...prev.settings, ...patch };
        if (mode === 'firebase' && firebaseUser) {
          const clients = getFirebaseClients();
          if (clients) {
            setDoc(doc(clients.db, 'users', firebaseUser.uid), nextSettings, { merge: true }).catch(
              () => {}
            );
          }
        }
        return { ...prev, settings: nextSettings };
      });
    },
    [mode, firebaseUser]
  );

  const addTransaction = useCallback(
    async (txInput: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const tx: Transaction = {
        ...txInput,
        id: makeId('tx'),
        createdAt: now,
        updatedAt: now,
      };
      setDataset((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
        settings: { ...prev.settings, lastUsedAccountId: tx.accountId },
      }));
      if (mode === 'firebase' && firebaseUser) {
        await syncTransactionToFirebase(firebaseUser.uid, tx);
        const clients = getFirebaseClients();
        if (clients) {
          setDoc(
            doc(clients.db, 'users', firebaseUser.uid),
            { lastUsedAccountId: tx.accountId },
            { merge: true }
          ).catch(() => {});
        }
      }
    },
    [mode, firebaseUser]
  );

  const updateTransaction = useCallback(
    async (tx: Transaction) => {
      const updated: Transaction = { ...tx, updatedAt: new Date().toISOString() };
      setDataset((prev) => ({
        ...prev,
        transactions: prev.transactions.map((item) => (item.id === updated.id ? updated : item)),
      }));
      if (mode === 'firebase' && firebaseUser) {
        await syncTransactionToFirebase(firebaseUser.uid, updated);
      }
    },
    [mode, firebaseUser]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      setDataset((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((item) => item.id !== txId),
      }));
      if (mode === 'firebase' && firebaseUser) {
        await deleteTransactionFromFirebase(firebaseUser.uid, txId);
      }
    },
    [mode, firebaseUser]
  );

  const upsertAccount = useCallback(
    async (accInput: Omit<Account, 'id'> & { id?: string }) => {
      const account: Account = {
        ...accInput,
        id: accInput.id || makeId('acc'),
      };
      setDataset((prev) => {
        const exists = prev.accounts.some((a) => a.id === account.id);
        return {
          ...prev,
          accounts: exists
            ? prev.accounts.map((a) => (a.id === account.id ? account : a))
            : [...prev.accounts, account],
        };
      });
      if (mode === 'firebase' && firebaseUser) {
        await syncDocToFirebase(firebaseUser.uid, 'accounts', account.id, account);
      }
    },
    [mode, firebaseUser]
  );

  const archiveAccount = useCallback(
    async (accountId: string, archived: boolean) => {
      let target: Account | undefined;
      setDataset((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => {
          if (a.id === accountId) {
            target = { ...a, archived };
            return target;
          }
          return a;
        }),
      }));
      if (mode === 'firebase' && firebaseUser && target) {
        await syncDocToFirebase(firebaseUser.uid, 'accounts', accountId, target);
      }
    },
    [mode, firebaseUser]
  );

  const upsertCategory = useCallback(
    async (catInput: Omit<Category, 'id'> & { id?: string }) => {
      const category: Category = {
        ...catInput,
        id: catInput.id || makeId('cat'),
      };
      setDataset((prev) => {
        const exists = prev.categories.some((c) => c.id === category.id);
        return {
          ...prev,
          categories: exists
            ? prev.categories.map((c) => (c.id === category.id ? category : c))
            : [...prev.categories, category],
        };
      });
      if (mode === 'firebase' && firebaseUser) {
        await syncDocToFirebase(firebaseUser.uid, 'categories', category.id, category);
      }
    },
    [mode, firebaseUser]
  );

  const archiveCategory = useCallback(
    async (categoryId: string, archived: boolean) => {
      let updated: Category | undefined;
      setDataset((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => {
          if (c.id === categoryId) {
            updated = { ...c, archived };
            return updated;
          }
          return c;
        }),
      }));
      if (mode === 'firebase' && firebaseUser && updated) {
        await syncDocToFirebase(firebaseUser.uid, 'categories', categoryId, updated);
      }
    },
    [mode, firebaseUser]
  );

  const addTrade = useCallback(
    async (tradeInput: Omit<Trade, 'id'>) => {
      const trade: Trade = { ...tradeInput, id: makeId('tr') };
      setDataset((prev) => ({
        ...prev,
        trades: [...prev.trades, trade],
      }));
      if (mode === 'firebase' && firebaseUser) {
        await syncDocToFirebase(firebaseUser.uid, 'trades', trade.id, trade);
        const mkt = await loadFirebaseMarketData([trade.symbol]);
        if (Object.keys(mkt.marketPrices).length > 0) {
          setMarketPrices((prev) => ({ ...prev, ...mkt.marketPrices }));
        }
      }
    },
    [mode, firebaseUser]
  );

  const deleteTrade = useCallback(
    async (tradeId: string) => {
      setDataset((prev) => ({
        ...prev,
        trades: prev.trades.filter((t) => t.id !== tradeId),
      }));
      if (mode === 'firebase' && firebaseUser) {
        await deleteDocFromFirebase(firebaseUser.uid, 'trades', tradeId);
      }
    },
    [mode, firebaseUser]
  );

  const upsertManualAsset = useCallback(
    async (assetInput: Omit<ManualAsset, 'id'> & { id?: string }) => {
      const asset: ManualAsset = { ...assetInput, id: assetInput.id || makeId('asset') };
      setDataset((prev) => {
        const exists = prev.manualAssets.some((a) => a.id === asset.id);
        return {
          ...prev,
          manualAssets: exists
            ? prev.manualAssets.map((a) => (a.id === asset.id ? asset : a))
            : [...prev.manualAssets, asset],
        };
      });
      if (mode === 'firebase' && firebaseUser) {
        await syncDocToFirebase(firebaseUser.uid, 'assets', asset.id, asset);
      }
    },
    [mode, firebaseUser]
  );

  const deleteManualAsset = useCallback(
    async (assetId: string) => {
      setDataset((prev) => ({
        ...prev,
        manualAssets: prev.manualAssets.filter((a) => a.id !== assetId),
      }));
      if (mode === 'firebase' && firebaseUser) {
        await deleteDocFromFirebase(firebaseUser.uid, 'assets', assetId);
      }
    },
    [mode, firebaseUser]
  );

  const saveAllocationTarget = useCallback(
    async (target: AllocationTarget) => {
      setDataset((prev) => ({
        ...prev,
        allocationTarget: target,
        settings: { ...prev.settings, driftThresholdPp: target.driftThreshold },
      }));
      if (mode === 'firebase' && firebaseUser) {
        await syncDocToFirebase(firebaseUser.uid, 'allocationTargets', 'default', target);
      }
    },
    [mode, firebaseUser]
  );

  const updateCustomMarketPrice = useCallback(
    (symbol: string, name: string, close: number, priceDate: string) => {
      setMarketPrices((prev) => ({
        ...prev,
        [symbol]: {
          symbol,
          name,
          close,
          priceDate,
          source: '使用者手動參考報價',
          fetchedAt: new Date().toISOString(),
        },
      }));
    },
    []
  );

  const exportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wealthnote-backup-${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [dataset]);

  const exportTransactionsCsv = useCallback(() => {
    const accMap = new Map(dataset.accounts.map((a) => [a.id, a.name]));
    const catMap = new Map(dataset.categories.map((c) => [c.id, c.name]));
    const header = ['日期', '類型', '金額', '幣別', '帳戶', '轉入帳戶', '分類', '備註'];
    const rows = dataset.transactions.map((tx) => [
      tx.date,
      tx.type,
      String(tx.amount),
      tx.currency,
      accMap.get(tx.accountId) || tx.accountId,
      tx.toAccountId ? accMap.get(tx.toAccountId) || tx.toAccountId : '',
      tx.categoryId ? catMap.get(tx.categoryId) || tx.categoryId : '',
      `"${(tx.note || '').replaceAll('"', '""')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wealthnote-transactions-${todayIsoDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [dataset]);

  const deleteAllDataAndAccount = useCallback(async () => {
    if (mode === 'firebase' && firebaseUser) {
      await deleteAllFirebaseUserData(firebaseUser.uid);
    }
    clearLocalDataset();
    setDataset(createEmptyDataset());
    setMode(null);
  }, [mode, firebaseUser]);

  const openQuickAdd = useCallback(() => {
    setEditingTransaction(null);
    setQuickAddOpen(true);
  }, []);

  const openEditTransaction = useCallback((tx: Transaction) => {
    setEditingTransaction(tx);
    setQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
    setEditingTransaction(null);
  }, []);

  const value: AppContextValue = {
    mode,
    firebaseUser,
    isFirebaseReady: isFirebaseConfigured,
    isLoading,
    isOnline,
    dataset,
    marketPrices,
    fxRates,
    accountBalances,
    portfolio,
    netWorth,
    monthlyReport,
    allocationReport,
    quickAddOpen,
    editingTransaction,
    activeFormula,
    setActiveFormula,
    openQuickAdd,
    openEditTransaction,
    closeQuickAdd,
    enterLocalMode,
    signInWithGoogle,
    logout,
    loadSampleData,
    dismissOnboarding,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    upsertAccount,
    archiveAccount,
    upsertCategory,
    archiveCategory,
    addTrade,
    deleteTrade,
    upsertManualAsset,
    deleteManualAsset,
    saveAllocationTarget,
    updateSettings,
    updateCustomMarketPrice,
    exportJson,
    exportTransactionsCsv,
    deleteAllDataAndAccount,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
