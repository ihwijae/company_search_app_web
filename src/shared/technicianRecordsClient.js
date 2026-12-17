async function request(action, payload, signal) {
  const response = await fetch('/api/technician-records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || '기술자 내역 요청에 실패했습니다.');
  }
  return result.data;
}

const technicianRecordsClient = {
  lookup: (payload, signal) => request('lookup', payload, signal),
  save: (payload) => request('save', payload),
};

export default technicianRecordsClient;
