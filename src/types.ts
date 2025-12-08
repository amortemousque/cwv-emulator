
export const COLLECTION_STOP_DELAY = 500;
export const EXPERIMENTS = ['eventTiming', 'loaf', 'profiling'] as const;
export const INP_STATUS = {
  GOOD: 'Good',
  NEEDS_IMPROVEMENT: 'Needs Improvement',
  POOR: 'Poor'
} as const;
export type ExperimentName = (typeof EXPERIMENTS)[number];
export type INPStatus = {
  status: string;
  className: string;
}