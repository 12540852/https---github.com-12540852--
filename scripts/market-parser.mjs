/**
 * Pure parser helpers for TWSE & TPEx OpenAPI daily closing quotes (N4).
 */

/**
 * Convert ROC date (e.g. "1151217" or "115/12/17") to ISO "2026-12-17".
 */
export function parseRocDate(rocStr) {
  if (!rocStr || typeof rocStr !== 'string') return null;
  const cleaned = rocStr.replaceAll('/', '').trim();
  if (/^\d{8}$/.test(cleaned)) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 6)}-${cleaned.slice(6, 8)}`;
  }
  if (/^\d{7}$/.test(cleaned)) {
    const rocYear = Number(cleaned.slice(0, 3));
    const year = rocYear + 1911;
    const month = cleaned.slice(3, 5);
    const day = cleaned.slice(5, 7);
    return `${year}-${month}-${day}`;
  }
  return null;
}

/**
 * Parse TWSE STOCK_DAY_ALL response rows.
 */
export function parseTwseDailyQuotes(rows) {
  if (!Array.isArray(rows)) return [];
  const results = [];
  for (const row of rows) {
    const symbol = String(row.Code ?? '').trim();
    const name = String(row.Name ?? '').trim();
    const rawClose = String(row.ClosingPrice ?? '').replaceAll(',', '').trim();
    const close = Number(rawClose);
    const priceDate = parseRocDate(row.Date);
    if (!symbol || !name || !Number.isFinite(close) || close <= 0 || !priceDate) {
      continue;
    }
    results.push({
      symbol,
      name,
      close,
      priceDate,
      source: 'TWSE OpenAPI',
    });
  }
  return results;
}

/**
 * Parse TPEx daily close quotes response rows.
 */
export function parseTpexDailyQuotes(rows) {
  if (!Array.isArray(rows)) return [];
  const results = [];
  for (const row of rows) {
    const symbol = String(row.SecuritiesCompanyCode ?? '').trim();
    const name = String(row.CompanyName ?? '').trim();
    const rawClose = String(row.Close ?? '').replaceAll(',', '').trim();
    const close = Number(rawClose);
    const priceDate = parseRocDate(row.Date);
    if (!symbol || !name || !Number.isFinite(close) || close <= 0 || !priceDate) {
      continue;
    }
    results.push({
      symbol,
      name,
      close,
      priceDate,
      source: 'TPEx OpenAPI',
    });
  }
  return results;
}
