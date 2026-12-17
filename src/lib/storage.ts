import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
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
} from '../types/domain';
import {
  DEFAULT_ALLOCATION_TARGET,
  DEFAULT_CATEGORIES,
  DEFAULT_FX_RATES,
  DEFAULT_MARKET_PRICES,
  createEmptyDataset,
  type UserDataset,
} from './defaults';
import { getFirebaseClients } from './firebase';

const LOCAL_STORAGE_KEY = 'wealthnote_local_dataset_v1';

export function loadLocalDataset(): UserDataset | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserDataset;
  } catch {
    return null;
  }
}

export function saveLocalDataset(dataset: UserDataset): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dataset));
}

export function clearLocalDataset(): void {
  localStorage.removeItem(LOCAL_STORAGE_KEY);
}

function dateStrToTimestamp(dateStr: string): Timestamp {
  return Timestamp.fromDate(new Date(`${dateStr}T00:00:00.000Z`));
}

function timestampToDateStr(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string') return val.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export async function loadFirebaseDataset(uid: string, displayName: string): Promise<UserDataset> {
  const clients = getFirebaseClients();
  if (!clients) throw new Error('Firebase is not configured');
  const { db } = clients;

  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    const starter = createEmptyDataset(displayName);
    await setDoc(userRef, starter.settings);
    const batch = writeBatch(db);
    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(db, `users/${uid}/categories`, cat.id), cat);
    }
    batch.set(doc(db, `users/${uid}/allocationTargets`, 'default'), DEFAULT_ALLOCATION_TARGET);
    await batch.commit();
    return starter;
  }

  const [accSnap, catSnap, txSnap, tradeSnap, assetSnap, allocSnap, snapSnap] = await Promise.all([
    getDocs(collection(db, `users/${uid}/accounts`)),
    getDocs(collection(db, `users/${uid}/categories`)),
    getDocs(collection(db, `users/${uid}/transactions`)),
    getDocs(collection(db, `users/${uid}/trades`)),
    getDocs(collection(db, `users/${uid}/assets`)),
    getDoc(doc(db, `users/${uid}/allocationTargets`, 'default')),
    getDocs(collection(db, `users/${uid}/snapshots`)),
  ]);

  const settings = {
    ...createEmptyDataset(displayName).settings,
    ...(userSnap.data() as UserDataset['settings']),
    lastActiveAt: new Date().toISOString(),
  };

  // Update lastActiveAt non-blocking for retention metric (N1-compliant anonymous stat)
  setDoc(userRef, { lastActiveAt: settings.lastActiveAt }, { merge: true }).catch(() => {});

  return {
    settings,
    accounts: accSnap.docs.map((d) => ({ ...(d.data() as Account), id: d.id })),
    categories: catSnap.empty
      ? DEFAULT_CATEGORIES
      : catSnap.docs.map((d) => ({ ...(d.data() as Category), id: d.id })),
    transactions: txSnap.docs.map((d) => {
      const raw = d.data();
      return {
        ...(raw as Omit<Transaction, 'id' | 'date'>),
        id: d.id,
        date: timestampToDateStr(raw.date),
      };
    }),
    trades: tradeSnap.docs.map((d) => ({ ...(d.data() as Trade), id: d.id })),
    manualAssets: assetSnap.docs.map((d) => ({ ...(d.data() as ManualAsset), id: d.id })),
    allocationTarget: allocSnap.exists()
      ? (allocSnap.data() as AllocationTarget)
      : DEFAULT_ALLOCATION_TARGET,
    snapshots: snapSnap.docs
      .map((d) => ({ ...(d.data() as NetWorthSnapshot), date: d.id }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export async function loadFirebaseMarketData(symbols: string[]): Promise<{
  marketPrices: Record<string, MarketPrice>;
  fxRates: Record<string, FxRate>;
}> {
  const clients = getFirebaseClients();
  if (!clients) {
    return { marketPrices: DEFAULT_MARKET_PRICES, fxRates: DEFAULT_FX_RATES };
  }
  const { db } = clients;

  const uniqueSymbols = Array.from(new Set(symbols.filter(Boolean)));
  const pricePromises = uniqueSymbols.map(async (sym) => {
    const snap = await getDoc(doc(db, 'marketPrices', sym));
    return snap.exists() ? (snap.data() as MarketPrice) : null;
  });

  const fxSnap = await getDocs(collection(db, 'fxRates'));
  const pricesList = await Promise.all(pricePromises);

  const marketPrices: Record<string, MarketPrice> = {};
  for (const p of pricesList) {
    if (p) marketPrices[p.symbol] = p;
  }

  const fxRates: Record<string, FxRate> = {};
  for (const d of fxSnap.docs) {
    fxRates[d.id] = d.data() as FxRate;
  }

  return { marketPrices, fxRates };
}

export async function syncTransactionToFirebase(uid: string, tx: Transaction): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  const payload = {
    ...tx,
    date: dateStrToTimestamp(tx.date),
  };
  await setDoc(doc(clients.db, `users/${uid}/transactions`, tx.id), payload);
}

export async function deleteTransactionFromFirebase(uid: string, txId: string): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await deleteDoc(doc(clients.db, `users/${uid}/transactions`, txId));
}

export async function syncDocToFirebase(
  uid: string,
  subcollection: string,
  docId: string,
  data: unknown
): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await setDoc(doc(clients.db, `users/${uid}/${subcollection}`, docId), data as Record<string, unknown>);
}

export async function deleteDocFromFirebase(
  uid: string,
  subcollection: string,
  docId: string
): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await deleteDoc(doc(clients.db, `users/${uid}/${subcollection}`, docId));
}

export async function deleteAllFirebaseUserData(uid: string): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  const { db, auth } = clients;

  const cols = [
    'accounts',
    'categories',
    'transactions',
    'trades',
    'assets',
    'allocationTargets',
    'budgets',
    'goals',
    'snapshots',
  ];

  for (const colName of cols) {
    const snap = await getDocs(collection(db, `users/${uid}/${colName}`));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'users', uid));
  if (auth.currentUser && auth.currentUser.uid === uid) {
    await auth.currentUser.delete();
  }
}
