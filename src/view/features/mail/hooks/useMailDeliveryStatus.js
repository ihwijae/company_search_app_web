import { useEffect, useState } from 'react';
import mailClient from '../../../../shared/mailClient.js';

export default function useMailDeliveryStatus(project, targets, sending) {
  const request = project && targets.length ? JSON.stringify({ project, targets }) : '';
  const [snapshot, setSnapshot] = useState({ request: '', rows: {} });

  useEffect(() => {
    if (!request || sending) return undefined;
    let current = true;
    mailClient.deliveryRequest('delivery-status', JSON.parse(request)).then(({ results }) => {
      if (current) {
        setSnapshot({ request, rows: Object.fromEntries(results.map((row) => [row.recipientId, row])) });
      }
    }).catch((error) => {
      if (current) console.error('[mail] delivery history lookup failed', error);
    });
    return () => { current = false; };
  }, [request, sending]);

  const setRow = (recipientId, row) => {
    setSnapshot((previous) => ({
      request,
      rows: {
        ...(previous.request === request ? previous.rows : {}),
        [recipientId]: row,
      },
    }));
  };
  return [snapshot.request === request ? snapshot.rows : {}, setRow];
}
