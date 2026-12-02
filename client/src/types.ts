export interface DateRange { start: string | null; end: string | null }
export interface Catalog { services: { service: string; regions: string[] }[]; dateRange: DateRange; historical: boolean }
export interface Metrics {
  requests: number; errors: number; errorRate: number | null; knownSpend: number | null;
  excludedCosts: number; costRecords: number; averageDailyP95: number | null; latencyDays: number;
  observedDays: number; trafficDays: number; recordCount: number;
}
export interface Assessment {
  service: string; before: Metrics; after: Metrics; errorEligible: boolean; latencyEligible: boolean;
  errorPointChange: number | null; errorRelativeChange: number | null; latencyChange: number | null;
  errorAlert: boolean; latencyAlert: boolean; attention: boolean;
}
export interface Alert extends Assessment { severity: 'high' | 'warning'; investigation: string }
export interface ServiceSummary extends Metrics { service: string; regions: string[]; attention: boolean; comparisonEligible: boolean }
export interface Daily extends Omit<Metrics, 'requests' | 'errors'> {
  date: string; requests: number | null; errors: number | null; observedServices: number; expectedServices: number;
}
export interface Dashboard {
  scope: DateRange & { service: string | null; search: string };
  totals: Metrics; daily: Daily[]; services: ServiceSummary[];
  comparison: {
    status: 'insufficient_range' | 'no_matches' | 'evaluated' | 'insufficient_coverage';
    current: DateRange | null; previous: DateRange | null; alerts: Alert[]; assessments: Assessment[];
    thresholds: { minimumDays: number; errorRelativeIncreasePercent: number; errorPercentagePointIncrease: number; latencyIncreasePercent: number };
  };
  coverage: { observedServiceDays: number; expectedServiceDays: number; missingServiceDays: number; percent: number | null; expectedServices: number; days: number; retainedRecords: number; missingLatency: number; excludedCosts: number };
}
export interface Quality {
  scope: string;
  summary: { rawRecords: number; retainedRecords: number; excludedRecords: number; duplicates: number; missingLatency: number; invalidLatency: number; negativeCosts: number; invalidCosts: number; excludedCosts: number; ambiguousRecords: number; invalidRecords: number; conflictingRecords: number; missingServiceDays: number; reordered: boolean; issueCount: number };
  issues: { type: string; row: number | null; date: string | null; service: string | null; message: string }[];
}
export interface Filters { service: string; startDate: string; endDate: string; search: string }
