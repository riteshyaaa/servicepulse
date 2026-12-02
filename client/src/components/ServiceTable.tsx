import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Server, TriangleAlert, CircleCheck, Minus } from 'lucide-react';
import type { Dashboard, ServiceSummary } from '../types';
import { integer, ms, percent, usd } from '../format';

type SortKey = 'requests' | 'errors' | 'errorRate' | 'averageDailyP95' | 'knownSpend';
export function ServiceTable({ data, onService }: { data: Dashboard; onService: (service: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; direction: 'ascending' | 'descending' }>({ key: 'requests', direction: 'descending' });
  const rows = [...data.services].sort((a, b) => {
    const av = a[sort.key], bv = b[sort.key];
    if (av === null) return bv === null ? a.service.localeCompare(b.service) : 1;
    if (bv === null) return -1;
    return (sort.direction === 'ascending' ? av - bv : bv - av) || a.service.localeCompare(b.service);
  });
  const columns: { key: SortKey; label: string; format: (value: number | null) => string }[] = [
    { key: 'requests', label: 'Requests', format: integer }, { key: 'errors', label: 'Errors', format: integer },
    { key: 'errorRate', label: 'Error rate', format: percent }, { key: 'averageDailyP95', label: 'Avg. daily p95', format: ms }, { key: 'knownSpend', label: 'Known spend', format: usd },
  ];
  const status = (row: ServiceSummary) => row.attention ? <span className="table-status text-amber"><TriangleAlert size={14} /> Review</span> : row.comparisonEligible ? <span className="table-status text-green"><CircleCheck size={14} /> No warning</span> : <span className="table-status muted"><Minus size={14} /> Unassessed</span>;
  return <section className="card service-performance" aria-labelledby="services-title">
    <div className="section-heading"><div><h2 id="services-title">Service performance <span className="count-badge">{rows.length}</span></h2><p>Select a service to focus your investigation</p></div><span className="subtle-label">Current filter scope</span></div>
    <div className="table-scroll"><table className="service-table"><caption className="sr-only">Service metrics, sortable by volume, errors, latency and cost</caption><thead><tr><th scope="col">Service / region</th>{columns.map(column => <th scope="col" key={column.key} aria-sort={sort.key === column.key ? sort.direction : 'none'}><button onClick={() => setSort({ key: column.key, direction: sort.key === column.key && sort.direction === 'descending' ? 'ascending' : 'descending' })}>{column.label}{sort.key !== column.key ? <ArrowUpDown size={12} /> : sort.direction === 'descending' ? <ArrowDown size={12} /> : <ArrowUp size={12} />}</button></th>)}<th scope="col">Attention</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.service} onClick={() => onService(row.service)} className={row.attention ? 'attention-row' : ''}>
        <th scope="row"><div className="service-name"><span className={`service-icon ${row.attention ? 'warning-icon' : ''}`}><Server size={16} /></span><div><button className="service-button" onClick={event => { event.stopPropagation(); onService(row.service); }} aria-label={`Filter to ${row.service}`}>{row.service}</button><small>{row.regions.join(', ')}</small></div></div></th>
        {columns.map(column => <td key={column.key} className={column.key === 'errorRate' && row.attention ? 'metric-warning' : ''}>{column.format(row[column.key])}{column.key === 'knownSpend' && row.excludedCosts > 0 && <span className="cost-marker" title={`${row.excludedCosts} cost records excluded`} aria-label={`${row.excludedCosts} cost records excluded`}>*</span>}</td>)}
        <td>{status(row)}</td>
      </tr>)}
    </tbody></table></div>
    <div className="table-footer"><span>{rows.length} services · {integer(data.coverage.retainedRecords)} retained observations</span><span>Average daily p95 is not a combined percentile.{data.coverage.excludedCosts > 0 ? ' * Excluded cost records.' : ''}</span></div>
  </section>;
}
