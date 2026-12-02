// What clients see in last_error. These never include provider status codes, configuration
// hints (such as an invalid API key) or internal error text; those stay in the server logs.
export const ANALYSIS_FAILURE_MESSAGES = {
  serviceUnavailable: 'The analysis service is unavailable right now. Try again later.',
  declined: 'The model declined to analyze this feedback.',
  unexpected: 'Analysis failed unexpectedly. Try again later.',
} as const;
