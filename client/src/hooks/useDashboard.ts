import { useEffect, useState } from 'react';
import { getJson } from '../services/api';
import type { Dashboard } from '../types';

export function useDashboard(url: string | null, retry: number) {
  const [state, setState] = useState<{ url: string | null; retry: number; data?: Dashboard; error?: string; loading: boolean }>({ url: null, retry: 0, loading: true });
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    setState({ url, retry, loading: true });
    const timer = setTimeout(() => {
      getJson<Dashboard>(url, controller.signal).then(data => {
        if (!controller.signal.aborted) setState({ url, retry, data, loading: false });
      }).catch(error => {
        if (!controller.signal.aborted) setState({ url, retry, error: error.message, loading: false });
      });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url, retry]);
  return state.url === url && state.retry === retry ? state : { loading: true };
}
