/**
 * Simple Logger utility
 */
const getTimestamp = () => new Date().toISOString();

export const logger = {
  info: (msg, meta = '') => console.log(`[INFO]  [${getTimestamp()}] ${msg}`, meta || ''),
  warn: (msg, meta = '') => console.warn(`[WARN]  [${getTimestamp()}] ${msg}`, meta || ''),
  error: (msg, meta = '') => console.error(`[ERROR] [${getTimestamp()}] ${msg}`, meta || ''),
};
