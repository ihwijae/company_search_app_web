const { pruneHistory } = require('./auth-history-service');

let timer;
let running = false;

function startHistoryCleanup() {
  if (timer) return;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await pruneHistory();
    } catch (error) {
      console.error('[auth-history] retention cleanup failed:', error);
    } finally {
      running = false;
    }
  };
  run();
  timer = setInterval(run, 60 * 60 * 1000);
  timer.unref();
}

module.exports = { startHistoryCleanup };
