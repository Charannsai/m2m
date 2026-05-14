/**
 * Structured logger. Per TRD §20 we MUST NEVER log plaintext messages
 * or sensitive metadata. Use named, redactable contexts.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';

interface Fields {
  [k: string]: string | number | boolean | undefined;
}

function emit(level: Level, scope: string, msg: string, fields?: Fields): void {
  // In production, route to Sentry / structured pipeline (TRD §20).
  // eslint-disable-next-line no-console
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  fn(`[${level}] [${scope}] ${msg}`, fields ?? '');
}

export const log = {
  debug: (scope: string, msg: string, f?: Fields) => emit('debug', scope, msg, f),
  info: (scope: string, msg: string, f?: Fields) => emit('info', scope, msg, f),
  warn: (scope: string, msg: string, f?: Fields) => emit('warn', scope, msg, f),
  error: (scope: string, msg: string, f?: Fields) => emit('error', scope, msg, f),
};
