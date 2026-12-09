async function request(params = {}, options = {}) {
  const response = await fetch(`/api/bid-notices?${new URLSearchParams(params)}`, options);
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new Error(payload.message || '공고를 불러오지 못했습니다.');
  return payload.data;
}

export const listNotices = (filters, signal) => request(filters, { signal });
export const getNotice = (id, signal) => request({ id }, { signal });
export const getCollectionStatus = () => request({ action: 'status' });
export const startCollection = () => request({ action: 'sync' }, { method: 'POST' });
