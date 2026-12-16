export const DELIVERY_LABELS = {
  pending: '미발송',
  sending: '발송 중',
  completed: '완료',
  failed: '실패',
  unknown: '발송 여부 확인 필요',
  partial: '일부 완료',
};

export const canSendDelivery = ({ status }) => status === 'pending' || status === 'failed';

export function summarizeDeliveries(deliveries = []) {
  if (!deliveries.length) return 'pending';
  const statuses = new Set(deliveries.map(({ status }) => status));
  if (statuses.has('unknown')) return 'unknown';
  if (statuses.has('sending')) return 'sending';
  if (statuses.size === 1) return deliveries[0].status;
  if (statuses.has('completed')) return 'partial';
  return 'failed';
}
