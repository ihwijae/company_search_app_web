import { useCallback, useEffect, useState } from 'react';
import { listNotices, getCollectionStatus, startCollection } from '../services/bidNoticesApi.js';

const dateString = (date) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10);
export const initialFilters = () => ({
  industry: '', region: '', keyword: '',
  from: dateString(new Date(Date.now() - 29 * 86400000)), to: dateString(new Date()),
  minAmount: '', maxAmount: '', openOnly: false, page: 1,
});

export default function useBidNotices() {
  const [filters, setFilters] = useState(initialFilters);
  const [data, setData] = useState({ items: [], totalCount: 0, page: 1, pageSize: 50 });
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [requesting, setRequesting] = useState(false);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const updateFilters = (patch) => setFilters((current) => ({ ...current, ...patch, page: patch.page || 1 }));

  useEffect(() => {
    if (status?.paused) {
      setData({ items: [], totalCount: 0, page: 1, pageSize: 50 });
      setLoading(false);
      setError('');
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listNotices(filters, controller.signal).then(setData).catch((reason) => {
      if (!controller.signal.aborted) {
        setError(reason.message);
        setData({ items: [], totalCount: 0, page: 1, pageSize: 50 });
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, revision, status?.paused]);

  useEffect(() => {
    let canceled = false;
    let lastCompleted;
    const poll = async () => {
      try {
        const next = await getCollectionStatus();
        if (canceled) return;
        setStatus(next);
        if (next.paused) {
          clearInterval(timer);
          clearInterval(listTimer);
        }
        const completed = next.lastSuccessAt || '';
        if (lastCompleted !== undefined && lastCompleted !== completed) reload();
        lastCompleted = completed;
      } catch (reason) { if (!canceled) setError(reason.message); }
    };
    void poll();
    const timer = setInterval(poll, 5000);
    const listTimer = setInterval(reload, 30000);
    return () => { canceled = true; clearInterval(timer); clearInterval(listTimer); };
  }, [reload]);

  const sync = async () => {
    setRequesting(true);
    setError('');
    try { setStatus(await startCollection()); } catch (reason) { setError(reason.message); }
    finally { setRequesting(false); }
  };

  return { filters, updateFilters, resetFilters: () => setFilters(initialFilters()), data, status, loading, error, reload, sync, requesting };
}
