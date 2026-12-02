import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartNoAxesCombined, Info } from 'lucide-react';
import type { Daily, Dashboard } from '../types';
import { compact, dateLabel, integer, ms, percent, usd } from '../format';

const METRICS = {
  requests: { label: 'Requests', title: 'Daily request volume', color: '#6366f1', unit: 'requests', format: integer, axis: compact },
  errorRate: { label: 'Error rate', title: 'Daily weighted error rate', color: '#e05a63', unit: '% of requests', format: percent, axis: (n: number) => `${Number(n.toFixed(2))}%` },
  knownSpend: { label: 'Spend', title: 'Daily known operational spend', color: '#169b8a', unit: 'USD', format: usd, axis: (n: number) => `$${compact(n)}` },
  averageDailyP95: { label: 'Latency', title: 'Daily p95 latency measurements', color: '#a06ad8', unit: 'milliseconds', format: ms, axis: (n: number) => `${compact(n)} ms` },
};
type Metric = keyof typeof METRICS;

function ChartTooltip({ active, payload, metric }: { active?: boolean; payload?: { payload: Daily }[]; metric: Metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return <div className="chart-tooltip"><strong>{dateLabel(row.date, true)}</strong><div><span>{METRICS[metric].label}</span><b>{METRICS[metric].format(row[metric])}</b></div><small>{row.observedServices}/{row.expectedServices} services observed</small>{metric === 'knownSpend' && row.excludedCosts > 0 && <small>{row.excludedCosts} cost record excluded</small>}{metric === 'averageDailyP95' && <small>Daily measurement; not a pooled percentile</small>}</div>;
}

export function Trends({ data }: { data: Dashboard }) {
  const [selected, setSelected] = useState<Metric>('requests');
  const singleService = data.services.length === 1;
  const metric = selected === 'averageDailyP95' && !singleService ? 'requests' : selected;
  const config = METRICS[metric];
  const hasValues = data.daily.some(row => row[metric] !== null);
  return <section className="card trends" aria-labelledby="trends-title">
    <div className="section-heading"><div><h2 id="trends-title">Usage trends</h2><p>{config.title} · {data.services.length === 1 ? data.services[0].service : 'selected services'}</p></div>
      <div className="segmented-control" aria-label="Chart metric">{(Object.keys(METRICS) as Metric[]).filter(key => key !== 'averageDailyP95' || singleService).map(key => <button key={key} aria-pressed={metric === key} onClick={() => setSelected(key)}>{METRICS[key].label}</button>)}</div>
    </div>
    <div className="chart-meta"><span className="chart-legend"><span style={{ background: config.color }} />{config.title}</span><span>{config.unit}</span></div>
    {hasValues ? <div className="chart-container" role="img" aria-label={`${config.title} from ${dateLabel(data.scope.start)} to ${dateLabel(data.scope.end)}. Exact daily values are also available in the table below.`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={data.daily} margin={{ top: 12, right: 12, bottom: 4, left: 0 }} accessibilityLayer>
          <defs><linearGradient id={`fill-${metric}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={config.color} stopOpacity={0.2} /><stop offset="100%" stopColor={config.color} stopOpacity={0.015} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#e9edf3" strokeDasharray="4 4" />
          <XAxis dataKey="date" tickFormatter={value => dateLabel(value)} minTickGap={42} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#68748a' }} dy={10} />
          <YAxis domain={[0, 'auto']} tickFormatter={config.axis} width={68} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#68748a' }} />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: '#a5adc0', strokeDasharray: '4 4' }} />
          <Area name={config.label} type="linear" dataKey={metric} stroke={config.color} strokeWidth={2.5} fill={`url(#fill-${metric})`} connectNulls={false} isAnimationActive={false} dot={data.daily.length === 1 ? { r: 4 } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 3 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div> : <div className="chart-empty"><ChartNoAxesCombined size={25} /><p>No measurements available for this metric.</p></div>}
    <div className="chart-footnote"><Info size={14} /><span>{metric === 'averageDailyP95' ? 'Missing latency stays a gap. Daily regional p95 measurements are averaged; this is not a combined p95.' : metric === 'errorRate' ? 'Daily errors ÷ daily requests. Missing days are gaps, not zero-error days.' : metric === 'knownSpend' ? 'Only valid, nonnegative costs are included. Missing or excluded costs can make daily spend incomplete.' : 'Daily totals of retained observations. Missing service-days can make volume incomplete.'}</span></div>
    <details className="daily-data"><summary>View daily values</summary><div className="table-scroll"><table><caption className="sr-only">Daily data for the current filters</caption><thead><tr><th scope="col">Date</th><th scope="col">Requests</th><th scope="col">Error rate</th><th scope="col">Known spend</th>{singleService && <th scope="col">Daily p95</th>}<th scope="col">Coverage</th></tr></thead><tbody>{data.daily.map(row => <tr key={row.date}><th scope="row">{dateLabel(row.date)}</th><td>{integer(row.requests)}</td><td>{percent(row.errorRate)}</td><td>{usd(row.knownSpend)}</td>{singleService && <td>{ms(row.averageDailyP95)}</td>}<td>{row.observedServices}/{row.expectedServices} services</td></tr>)}</tbody></table></div></details>
  </section>;
}
