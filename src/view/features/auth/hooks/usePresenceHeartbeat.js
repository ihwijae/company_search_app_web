import { useEffect } from 'react';
import authClient from '../../../../shared/authClient.js';

export default function usePresenceHeartbeat(authenticated, onSessionExpired) {
  useEffect(() => {
    if (!authenticated) return undefined;
    let stopped = false;
    let pending = false;
    const heartbeat = async () => {
      if (pending || stopped) return;
      pending = true;
      try {
        await authClient.heartbeat();
      } catch (error) {
        if (!stopped && error.status === 401) onSessionExpired();
      } finally {
        pending = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') heartbeat();
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 30_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', heartbeat);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', heartbeat);
    };
  }, [authenticated, onSessionExpired]);
}
