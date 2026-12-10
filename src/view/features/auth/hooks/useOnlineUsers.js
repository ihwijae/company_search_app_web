import { useCallback, useEffect, useState } from 'react';
import authClient from '../../../../shared/authClient.js';

export default function useOnlineUsers() {
  const [state, setState] = useState({ users: [], updatedAt: null, loading: true, error: '' });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let canceled = false;
    let timer;
    const load = async () => {
      setState((previous) => ({ ...previous, loading: true }));
      try {
        const payload = await authClient.getOnlineUsers();
        if (!canceled) setState({ users: payload.users, updatedAt: payload.updatedAt, loading: false, error: '' });
      } catch (error) {
        if (!canceled) setState({ users: [], updatedAt: null, loading: false, error: error.message });
      } finally {
        if (!canceled) timer = window.setTimeout(load, 15_000);
      }
    };
    load();
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [revision]);

  return { ...state, reload };
}
