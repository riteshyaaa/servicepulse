import { useEffect, useState } from 'react';
import { Activity, CalendarDays, ChevronDown, Database, Filter, Info, LoaderCircle, RotateCcw, Search, Server, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { getJson } from './services/api';
import { useDashboard } from './hooks/useDashboard';
import type { Catalog, Filters, Quality } from './types';
import { dateLabel, percent, rangeLabel } from './format';
import { Attention, KpiCards } from './components/Overview';
import { Trends } from './components/Trends';
import { ServiceTable } from './components/ServiceTable';
import { DataQuality } from './components/DataQuality';

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <div className="card state-panel" role="alert"><span className="icon-tile rose"><TriangleAlert size={24} /></span><h2>Unable to load the dashboard</h2><p>{message}</p><button className="button primary-button" onClick={retry}><RotateCcw size={15} /> Retry</button></div>;
}
function Loading() {
  return <div className="loading-panel" role="status" aria-live="polite"><div className="loading-label"><LoaderCircle size={18} className="spinner" /> Reading service observations…</div><div className="kpi-grid">{[1, 2, 3].map(i => <div className="card skeleton-card" key={i}><div className="skeleton short" /><div className="skeleton tall" /><div className="skeleton" /></div>)}</div><div className="card skeleton-chart"><div className="skeleton short" /><div className="skeleton tall" /></div></div>;
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<{ catalog: Catalog; quality: Quality } | null>(null);
  const [initialError, setInitialError] = useState('');
  const [reload, setReload] = useState(0);
  const [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState<Filters>({ service: '', startDate: '', endDate: '', search: '' });
  useEffect(() => {
    const controller = new AbortController();
    setInitialError('');
    Promise.all([getJson<Catalog>('/api/services', controller.signal), getJson<Quality>('/api/data-quality', controller.signal)]).then(([catalog, quality]) => {
      if (controller.signal.aborted) return;
      setFilters({ service: '', search: '', startDate: catalog.dateRange.start || '', endDate: catalog.dateRange.end || '' });
      setBootstrap({ catalog, quality });
    }).catch(error => { if (!controller.signal.aborted) setInitialError(error.message); });
    return () => controller.abort();
  }, [reload]);
  const emptySource = bootstrap !== null && bootstrap.catalog.dateRange.start === null;
  const invalidDates = !!bootstrap && !emptySource && (!filters.startDate || !filters.endDate || filters.startDate > filters.endDate);
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''));
  const url = bootstrap && !invalidDates ? `/api/dashboard?${query}` : null;
  const result = useDashboard(url, retry);
  const data = 'data' in result ? result.data : undefined;
  const reset = () => {
    if (bootstrap) setFilters({ service: '', search: '', startDate: bootstrap.catalog.dateRange.start || '', endDate: bootstrap.catalog.dateRange.end || '' });
  };
  const chooseService = (service: string) => setFilters(current => ({ ...current, service }));
  const updateFilter = (key: keyof Filters, value: string) => setFilters(current => ({ ...current, [key]: value }));

  return <><a className="skip-link" href="#main">Skip to overview</a>
    <header className="topbar"><div className="topbar-inner"><a className="brand" href="#main" aria-label="ServicePulse overview"><span className="brand-mark"><Activity size={24} strokeWidth={2.5} /></span>ServicePulse</a><span className="workspace-label">Operations workspace</span><div className="topbar-right"><a href="#data-quality" className="data-link"><Database size={15} /> Data integrity</a><span className="historical-badge"><CalendarDays size={14} /> Historical dataset</span></div></div></header>
    <main id="main" className="page-shell">
      <div className="page-heading"><div><div className="eyebrow">SERVICE INTELLIGENCE <span>/</span> OVERVIEW</div><h1>Operations Overview</h1><p>A clear view of performance, spend, and what needs your attention.</p></div><div className="dataset-date"><CalendarDays size={19} /><div><span>Dataset period</span><strong>{bootstrap ? rangeLabel(bootstrap.catalog.dateRange.start, bootstrap.catalog.dateRange.end) : 'Loading date range…'}</strong></div></div></div>
      {initialError ? <ErrorState message={initialError} retry={() => setReload(value => value + 1)} /> : !bootstrap ? <Loading /> : <>
        <section className="card filter-toolbar" aria-label="Dashboard filters"><div className="filter-intro"><SlidersHorizontal size={18} /><span>Filter view</span></div>
          <label className="field service-field"><span id="service-filter-label">Service</span><span className="select-wrap"><select aria-labelledby="service-filter-label" value={filters.service} onChange={event => updateFilter('service', event.target.value)}><option value="">All services</option>{bootstrap.catalog.services.map(item => <option key={item.service} value={item.service}>{item.service}</option>)}</select><ChevronDown size={15} /></span></label>
          <label className="field"><span>Start date</span><input type="date" value={filters.startDate} onChange={event => updateFilter('startDate', event.target.value)} aria-invalid={invalidDates} aria-describedby={invalidDates ? 'date-error' : undefined} /></label>
          <label className="field"><span>End date</span><input type="date" value={filters.endDate} onChange={event => updateFilter('endDate', event.target.value)} aria-invalid={invalidDates} aria-describedby={invalidDates ? 'date-error' : undefined} /></label>
          <label className="field search-field"><span>Search</span><span className="input-with-icon"><Search size={16} /><input type="search" placeholder="Service or region…" maxLength={100} value={filters.search} onChange={event => updateFilter('search', event.target.value)} /></span></label>
          <button className="button reset-button" onClick={reset}><RotateCcw size={14} /> Reset</button>
        </section>
        {invalidDates ? <div className="validation-message" id="date-error" role="alert"><TriangleAlert size={18} /> Choose both dates, with the start date on or before the end date.</div>
          : 'error' in result && result.error ? <ErrorState message={result.error} retry={() => setRetry(value => value + 1)} />
            : result.loading || !data ? <Loading /> : <>
              <div className="scope-bar" aria-live="polite"><span><Server size={14} /> {filters.service || 'All services'} <span className="scope-divider">/</span> {dateLabel(data.scope.start)} – {dateLabel(data.scope.end)}{filters.search && <span className="search-scope"> · “{filters.search}”</span>}</span><span className={data.coverage.missingServiceDays ? 'text-amber' : ''}><Info size={14} /> {data.coverage.observedServiceDays}/{data.coverage.expectedServiceDays} service-days · {percent(data.coverage.percent)} coverage</span></div>
              {data.totals.recordCount === 0 ? <div className="card state-panel" role="status"><span className="icon-tile slate"><Filter size={24} /></span><h2>No matching observations</h2><p>{emptySource ? 'The source dataset is empty. Add the supplied data file and restart the server.' : 'Try a different service, date range or search term. No values have been inferred for this selection.'}</p><button className="button primary-button" onClick={reset}>Reset filters</button></div>
                : <><KpiCards data={data} /><Attention data={data} onService={chooseService} /><Trends data={data} /><ServiceTable data={data} onService={chooseService} /></>}
            </>}
        <DataQuality quality={bootstrap.quality} />
      </>}
      <footer className="page-footer"><span><Activity size={14} /> ServicePulse <span className="footer-dot">·</span> Clarity for your morning review.</span><span>Historical observations · No live monitoring</span></footer>
    </main>
  </>;
}
