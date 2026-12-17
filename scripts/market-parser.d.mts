export interface ParsedQuote {
  symbol: string;
  name: string;
  close: number;
  priceDate: string;
  source: string;
}

export function parseRocDate(rocStr: string): string | null;
export function parseTwseDailyQuotes(rows: unknown[]): ParsedQuote[];
export function parseTpexDailyQuotes(rows: unknown[]): ParsedQuote[];
