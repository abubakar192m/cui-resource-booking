const silent = process.env.NODE_ENV === 'test';

const write = (level, args) => {
  if (silent && level !== 'error') return;
  const stamp = new Date().toISOString();
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  fn(`[${stamp}] ${level.toUpperCase()}`, ...args);
};

export const logger = {
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};
