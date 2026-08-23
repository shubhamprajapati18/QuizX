'use strict';

/**
 * Lightweight structured logger for the QuizX parser pipeline.
 *
 * Features:
 *  - Four log levels: DEBUG < INFO < WARN < ERROR
 *  - Controlled by LOG_LEVEL env variable (default: 'info')
 *  - Each log call emits a JSON-structured line with:
 *      timestamp, level, message, and any extra context fields
 *  - In non-production environments the output is pretty-printed to the console;
 *    in production (NODE_ENV=production) it is newline-delimited JSON for log aggregators.
 *
 * Usage:
 *   const logger = require('./logger');
 *   logger.info('Parsing started', { filename: 'exam.pdf', sessionId: 'abc' });
 *   logger.error('Parse failed', { error: err.message, stack: err.stack });
 *
 *   // Child logger — carries fixed context fields on every call:
 *   const child = logger.child({ sessionId: 'abc', filename: 'exam.pdf' });
 *   child.info('Page batch processed', { batch: 1, pages: 10 });
 */

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

const ENV_LEVEL = (process.env.LOG_LEVEL || 'info').toLowerCase();
const ACTIVE_LEVEL = LEVELS[ENV_LEVEL] !== undefined ? LEVELS[ENV_LEVEL] : LEVELS.info;
const IS_PROD = process.env.NODE_ENV === 'production';

/**
 * Emits one log entry to the appropriate console method.
 * @param {string} level - 'debug'|'info'|'warn'|'error'
 * @param {string} message
 * @param {Object} [context] - Extra key-value pairs merged into the log entry
 * @param {Object} [fixedContext] - Fields always present (from child logger)
 */
function _emit(level, message, context = {}, fixedContext = {}) {
  if (LEVELS[level] < ACTIVE_LEVEL) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level: level.toUpperCase(),
    message,
    ...fixedContext,
    ...context,
  };

  const consoleFn =
    level === 'error' ? console.error :
    level === 'warn'  ? console.warn  :
    level === 'debug' ? console.debug :
    console.log;

  if (IS_PROD) {
    consoleFn(JSON.stringify(entry));
  } else {
    // Human-readable in development: coloured prefix + JSON context
    const colours = { DEBUG: '\x1b[36m', INFO: '\x1b[32m', WARN: '\x1b[33m', ERROR: '\x1b[31m' };
    const reset = '\x1b[0m';
    const colour = colours[entry.level] || '';
    const ctx = { ...fixedContext, ...context };
    const ctxStr = Object.keys(ctx).length > 0 ? ` ${JSON.stringify(ctx)}` : '';
    consoleFn(`${colour}[${entry.level}]${reset} ${entry.timestamp} — ${message}${ctxStr}`);
  }
}

const logger = {
  debug: (msg, ctx) => _emit('debug', msg, ctx),
  info:  (msg, ctx) => _emit('info',  msg, ctx),
  warn:  (msg, ctx) => _emit('warn',  msg, ctx),
  error: (msg, ctx) => _emit('error', msg, ctx),

  /**
   * Creates a child logger that merges fixed context fields into every log call.
   * @param {Object} fixedContext
   * @returns {Object} child logger
   */
  child(fixedContext = {}) {
    return {
      debug: (msg, ctx) => _emit('debug', msg, ctx, fixedContext),
      info:  (msg, ctx) => _emit('info',  msg, ctx, fixedContext),
      warn:  (msg, ctx) => _emit('warn',  msg, ctx, fixedContext),
      error: (msg, ctx) => _emit('error', msg, ctx, fixedContext),
    };
  },
};

module.exports = logger;
