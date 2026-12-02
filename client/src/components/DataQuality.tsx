import { Database, ChevronDown, Info } from 'lucide-react';
import type { Quality } from '../types';
import { dateLabel, integer } from '../format';

const issueNames: Record<string, string> = {
  duplicate: 'Exact duplicate', missing_latency: 'Missing latency', invalid_latency: 'Invalid latency',
  negative_cost: 'Unverified billing adjustment', invalid_cost: 'Invalid cost', ambiguous_service: 'Ambiguous service identity',
  invalid_record: 'Invalid record', conflicting_record: 'Conflicting observation', unsorted: 'Unsorted source', missing_service_day: 'Missing service-day',
};
export function DataQuality({ quality }: { quality: Quality }) {
  const s = quality.summary;
  return <section id="data-quality" className="card quality-panel">
    <details><summary className="quality-summary"><span className="heading-with-icon"><span className="icon-tile slate"><Database size={19} /></span><span><span className="quality-title">Data quality & methodology</span><span className="quality-subtitle">Entire source dataset · {s.issueCount} issue{s.issueCount === 1 ? '' : 's'} recorded · filters do not change these counts</span></span></span><span className="quality-toggle"><span className="badge neutral-badge">{s.excludedRecords} rows excluded</span><ChevronDown size={18} /></span></summary>
      <div className="quality-content"><div className="quality-stats">{[
        ['Raw records', s.rawRecords], ['Retained records', s.retainedRecords], ['Rows excluded', s.excludedRecords], ['Duplicates removed', s.duplicates],
        ['Missing latency', s.missingLatency], ['Costs excluded', s.excludedCosts], ['Ambiguous records', s.ambiguousRecords], ['Missing service-days', s.missingServiceDays],
      ].map(([label, value]) => <div key={label}><strong>{integer(Number(value))}</strong><span>{label}</span></div>)}</div>
        <div className="quality-note"><Info size={16} /><p>Excluding a cost or latency measurement does not remove its other usable fields. Entire rows are excluded only for duplicates, ambiguous identities, conflicting observations or invalid required fields. Source JSON is preserved unchanged.</p></div>
        <ul className="issue-list">{quality.issues.map((issue, index) => <li key={index}><div><strong>{issueNames[issue.type] || issue.type}</strong><span>{[issue.service, issue.date ? dateLabel(issue.date, true) : null, issue.row ? `Source row ${issue.row}` : null].filter(Boolean).join(' · ')}</span></div><p>{issue.message}</p></li>)}</ul>
        <div className="methodology"><h3>How to read the numbers</h3><p>Error rate = total errors ÷ total requests × 100. Known spend sums nonnegative costs in cents. Latency averages available daily measurements; it is not a pooled p95. Coverage counts observed service-days against all expected service-days in the selected scope.</p><p>Warnings compare the last 7 selected calendar days to the preceding 7. Error rate must rise at least 50% and 0.5 percentage points; latency must rise at least 30%. Each metric requires at least 6 usable days in each week. A zero error baseline triggers only when the new rate reaches 0.5%; a zero latency baseline is not assessed.</p></div>
      </div>
    </details>
  </section>;
}
