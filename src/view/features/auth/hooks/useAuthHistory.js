import { useCallback, useEffect, useState } from 'react';
import authClient from '../../../../shared/authClient.js';

export default function useAuthHistory() {
  const [query, setQuery] = useState({ userId: '', page: 1 });
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ events: [], total: 0, pageSize: 50, loading: true, error: '' });
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const search = (userId) => setQuery({ userId: userId.trim(), page: 1 });
  const changePage = (page) => setQuery((previous) => ({ ...previous, page }));

  useEffect(() => {
    let canceled = false;
    let timer;
    const load = async () => {
      setState((previous) => ({ ...previous, loading: true, error: '' }));
      try {
        const payload = await authClient.getAuthHistory(query);
        if (!canceled) {
          const lastPage = Math.max(1, Math.ceil(payload.total / payload.pageSize));
          if (query.page > lastPage) setQuery({ ...query, page: lastPage });
          else setState({ ...payload, loading: false, error: '' });
        }
      } catch (error) {
        if (!canceled) setState({ events: [], total: 0, pageSize: 50, loading: false, error: error.message });
      } finally {
        if (!canceled) timer = window.setTimeout(load, 30_000);
      }
    };
    load();
    return () => { canceled = true; window.clearTimeout(timer); };
  }, [query, revision]);

  return { ...state, query, search, changePage, reload };
}
