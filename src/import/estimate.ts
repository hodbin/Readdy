/**
 * What analysing an imported text would take, shown before anything starts.
 * The numbers are provisional until the proxy server exists and the price is
 * decided with the owner: the cost is the model's own (Opus, estimated
 * 2026-12-18), not a sales price.
 */
export interface AnalysisRates {
  /** Model cost in US dollars for 1,000 words. */
  usdPer1000Words: number;
  /** Words sent in one request. */
  wordsPerRequest: number;
  /** Requests running at the same time. */
  parallelRequests: number;
  /** How long one request takes. */
  minutesPerRequest: number;
}

export const PROVISIONAL_RATES: AnalysisRates = {
  usdPer1000Words: 0.45,
  wordsPerRequest: 700,
  parallelRequests: 8,
  minutesPerRequest: 2.5,
};

export interface AnalysisEstimate {
  minutes: number;
  /** Rounded up to a cent. */
  usd: number;
}

export function estimateAnalysis(
  words: number,
  rates: AnalysisRates = PROVISIONAL_RATES,
): AnalysisEstimate {
  if (words <= 0) return { minutes: 0, usd: 0 };
  const requests = Math.ceil(words / rates.wordsPerRequest);
  const rounds = Math.ceil(requests / rates.parallelRequests);
  return {
    minutes: Math.ceil(rounds * rates.minutesPerRequest),
    usd: Math.ceil((words / 1000) * rates.usdPer1000Words * 100) / 100,
  };
}
