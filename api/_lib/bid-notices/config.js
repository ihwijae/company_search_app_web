// Explicitly paused at the user's request. Restart/deployment must not resume it.
const isEnabled = () => process.env.BID_NOTICES_ENABLED === 'true';

function assertEnabled() {
  if (!isEnabled()) throw Object.assign(new Error('입찰공고 기능이 일시 중지되었습니다.'), { status: 503 });
}

module.exports = { isEnabled, assertEnabled };
