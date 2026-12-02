import { Activity, TriangleAlert, CircleDollarSign, Layers3, ShieldCheck, Info, Search } from 'lucide-react';
import type { Dashboard } from '../types';
import { compact, integer, percent, usd, ms, rangeLabel } from '../format';

export function KpiCards({ data }: { data: Dashboard }) {
  const { totals, coverage } = data;
  return <section className="kpi-grid" aria-label="Key performance indicators">
    <article className="card kpi">
      <div className="kpi-label"><span>Total requests</span><span className="icon-tile indigo"><Layers3 size={19} /></span></div>
      <p className="kpi-value" data-testid="total-requests" title={integer(totals.requests)}>{totals.recordCount ? compact(totals.requests) : 'N/A'}</p>
      <p className="kpi-detail">{integer(totals.requests)} requests across {data.services.length} services</p>
      <div className="kpi-footer"><span className="small-dot indigo-dot" /> Sum of retained request counts</div>
    </article>
    <article className="card kpi">
      <div className="kpi-label"><span>Error rate</span><span className="icon-tile rose"><Activity size={19} /></span></div>
      <p className="kpi-value" data-testid="error-rate">{percent(totals.errorRate)}</p>
      <p className="kpi-detail">{integer(totals.errors)} errors in the selected period</p>
      <div className="kpi-footer"><Info size={14} /> Weighted by request volume</div>
    </article>
    <article className="card kpi">
      <div className="kpi-label"><span>Known operational spend</span><span className="icon-tile teal"><CircleDollarSign size={19} /></span></div>
      <p className="kpi-value" data-testid="known-spend">{usd(totals.knownSpend)}</p>
      <p className="kpi-detail">USD · {integer(totals.costRecords)} valid, nonnegative cost records</p>
      <div className={`kpi-footer ${coverage.excludedCosts ? 'text-amber' : ''}`}>
        {coverage.excludedCosts ? <TriangleAlert size={14} /> : <Info size={14} />}
        {coverage.excludedCosts ? `${coverage.excludedCosts} cost record${coverage.excludedCosts === 1 ? '' : 's'} excluded from spend` : 'Sum of valid, nonnegative costs'}
      </div>
    </article>
  </section>;
}

export function Attention({ data, onService }: { data: Dashboard; onService: (service: string) => void }) {
  const { comparison: c } = data;
  const unchecked = c.assessments.filter(a => !a.errorEligible || !a.latencyEligible).length;
  return <section className={`attention card ${c.alerts.length ? 'has-alerts' : ''}`} aria-labelledby="attention-title">
    <div className="section-heading">
      <div className="heading-with-icon"><span className={`icon-tile ${c.alerts.length ? 'amber' : 'slate'}`}>{c.alerts.length ? <TriangleAlert size={19} /> : <ShieldCheck size={19} />}</span>
        <div><h2 id="attention-title">{c.alerts.length ? 'Action required' : 'Performance review'}</h2><p>Latest 7 calendar days compared with the preceding 7</p></div>
      </div>
      {c.alerts.length > 0 && <span className="badge amber-badge">{c.alerts.length} service{c.alerts.length === 1 ? '' : 's'} to review</span>}
    </div>
    {c.alerts.map(alert => <article className="alert-item" key={alert.service}>
      <div className="alert-main"><div className="alert-title"><h3>{alert.service}</h3><span className={`badge ${alert.severity === 'high' ? 'red-badge' : 'amber-badge'}`}>{alert.severity === 'high' ? 'High attention' : 'Warning'}</span></div>
        <p className="alert-description">{alert.errorAlert && alert.latencyAlert ? 'Errors and latency are rising together.' : alert.errorAlert ? 'Error rate has increased significantly.' : 'Latency has increased significantly.'} Prioritize an investigation.</p>
        <div className="alert-metrics">
          {alert.errorAlert && <div><span>Weighted error rate</span><strong>{percent(alert.before.errorRate)} <span className="metric-to">to</span> {percent(alert.after.errorRate)}</strong><small>+{alert.errorPointChange?.toFixed(2)} percentage points</small></div>}
          {alert.latencyAlert && <div><span>Average daily p95</span><strong>{ms(alert.before.averageDailyP95)} <span className="metric-to">to</span> {ms(alert.after.averageDailyP95)}</strong><small>+{alert.latencyChange?.toFixed(0)}% latency increase</small></div>}
        </div>
        <p className="investigation"><Search size={15} /><span>{alert.investigation}</span></p>
      </div>
      <button className="button investigation-button" onClick={() => onService(alert.service)}>Investigate service</button>
    </article>)}
    {!c.alerts.length && <p className="review-message">
      {c.status === 'insufficient_range' ? 'Choose at least 14 calendar days to compare two complete weekly windows.'
        : c.status === 'no_matches' ? 'No matching observations are available for comparison.'
          : c.status === 'insufficient_coverage' ? 'Not enough observations to assess a change. Each metric needs at least 6 observed days in both weeks.'
            : 'No deterioration crossed the configured warning thresholds. This does not establish that every service is healthy.'}
    </p>}
    <div className="attention-footer">
      {c.current && c.previous && c.status !== 'insufficient_range' && <span>{rangeLabel(c.previous.start, c.previous.end)} <span className="muted">vs.</span> {rangeLabel(c.current.start, c.current.end)}</span>}
      <span>Heuristic warnings · not SLOs{unchecked > 0 && c.status === 'evaluated' ? ` · ${unchecked} service(s) have an unassessed metric` : ''}</span>
    </div>
  </section>;
}
