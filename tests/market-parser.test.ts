import { describe, expect, it } from 'vitest';
import { parseRocDate, parseTpexDailyQuotes, parseTwseDailyQuotes } from '../scripts/market-parser.mjs';

describe('TWSE & TPEx OpenAPI Parser (N4)', () => {
  it('converts 7-digit ROC dates to ISO YYYY-MM-DD', () => {
    expect(parseRocDate('1151217')).toBe('2026-12-17');
    expect(parseRocDate('115/01/05')).toBe('2026-01-05');
    expect(parseRocDate('20261217')).toBe('2026-12-17');
    expect(parseRocDate('')).toBeNull();
  });

  it('filters invalid closing prices ("--") and keeps valid TWSE quotes', () => {
    const parsed = parseTwseDailyQuotes([
      { Code: '0050', Name: '元大台灣50', ClosingPrice: '195.50', Date: '1151217' },
      { Code: '9999', Name: '無成交', ClosingPrice: '--', Date: '1151217' },
      { Code: '2330', Name: '台積電', ClosingPrice: '1,060.00', Date: '1151217' },
    ]);

    expect(parsed).toEqual([
      { symbol: '0050', name: '元大台灣50', close: 195.5, priceDate: '2026-12-17', source: 'TWSE OpenAPI' },
      { symbol: '2330', name: '台積電', close: 1060, priceDate: '2026-12-17', source: 'TWSE OpenAPI' },
    ]);
  });

  it('parses TPEx quotes safely', () => {
    const parsed = parseTpexDailyQuotes([
      { SecuritiesCompanyCode: '00679B', CompanyName: '元大美債20年', Close: '29.85', Date: '1151217' },
      { SecuritiesCompanyCode: '0000', CompanyName: 'Bad', Close: '', Date: '1151217' },
    ]);
    expect(parsed).toEqual([
      { symbol: '00679B', name: '元大美債20年', close: 29.85, priceDate: '2026-12-17', source: 'TPEx OpenAPI' },
    ]);
  });
});
