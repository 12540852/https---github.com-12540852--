import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { parseTpexDailyQuotes, parseTwseDailyQuotes } from './market-parser.mjs';

const TWSE_URL = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';
const TPEX_URL = 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes';
const FX_URL = 'https://open.er-api.com/v6/latest/TWD';

async function fetchJsonWithRetry(url, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WealthNote-MarketSync/1.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function main() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    console.error('FIREBASE_SERVICE_ACCOUNT secret is missing; skipping Firestore write.');
    process.exitCode = 1;
    return;
  }

  const serviceAccount = JSON.parse(serviceAccountJson);
  if (!getApps().length) {
    initializeApp({ credential: cert(serviceAccount) });
  }
  const db = getFirestore();
  const fetchedAt = new Date().toISOString();

  const quotes = [];
  try {
    const twseRows = await fetchJsonWithRetry(TWSE_URL);
    quotes.push(...parseTwseDailyQuotes(twseRows));
  } catch (err) {
    console.warn('TWSE fetch failed (preserving previous quotes):', err.message);
  }

  try {
    const tpexRows = await fetchJsonWithRetry(TPEX_URL);
    quotes.push(...parseTpexDailyQuotes(tpexRows));
  } catch (err) {
    console.warn('TPEx fetch failed (preserving previous quotes):', err.message);
  }

  if (quotes.length === 0) {
    console.log('No new quotes parsed (non-trading day or API unavailable). Existing values preserved.');
  } else {
    // Write in Firestore batches of 450 documents (max 500 per batch)
    const BATCH_LIMIT = 450;
    for (let i = 0; i < quotes.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      const slice = quotes.slice(i, i + BATCH_LIMIT);
      for (const q of slice) {
        const ref = db.collection('marketPrices').doc(q.symbol);
        batch.set(
          ref,
          {
            symbol: q.symbol,
            name: q.name,
            close: q.close,
            priceDate: q.priceDate,
            source: q.source,
            fetchedAt,
          },
          { merge: true }
        );
      }
      await batch.commit();
    }
    console.log(`Updated ${quotes.length} marketPrices documents.`);
  }

  // Update FX rates (USD_TWD, JPY_TWD, EUR_TWD)
  try {
    const fxJson = await fetchJsonWithRetry(FX_URL);
    if (fxJson?.result === 'success' && fxJson?.rates) {
      const rateDate = new Date((fxJson.time_last_update_unix || Date.now() / 1000) * 1000)
        .toISOString()
        .slice(0, 10);
      const pairs = ['USD', 'JPY', 'EUR'];
      const batch = db.batch();
      for (const cur of pairs) {
        const twdToCur = fxJson.rates[cur];
        if (typeof twdToCur === 'number' && twdToCur > 0) {
          const rate = Number((1 / twdToCur).toFixed(4));
          const pair = `${cur}_TWD`;
          batch.set(
            db.collection('fxRates').doc(pair),
            {
              pair,
              rate,
              rateDate,
              source: 'ExchangeRate-API Open',
              fetchedAt,
            },
            { merge: true }
          );
        }
      }
      await batch.commit();
      console.log('Updated FX rates.');
    }
  } catch (err) {
    console.warn('FX fetch failed (preserving previous rates):', err.message);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
