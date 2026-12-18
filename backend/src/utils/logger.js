import winston from 'winston';

const SENSITIVE_KEY_PATTERN =
  /^(password|passwordhash|token|jwt|authorization|cookie|set-cookie|apikey|x-internal-api-key|secret|mongouri|gemini_api_key|internal_api_key|jwt_secret)$/i;

/**
 * Recursively redact sensitive keys from log metadata objects.
 * @param {unknown} value
 * @returns {unknown}
 */
export function redactSensitive(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = redactSensitive(val, depth + 1);
      }
    }
    return sanitized;
  }
  return value;
}

const redactFormat = winston.format((info) => {
  const cleaned = { ...info };
  for (const key of Object.keys(cleaned)) {
    if (key === 'level' || key === 'message' || key === 'timestamp') {
      continue;
    }
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = '[REDACTED]';
    } else {
      cleaned[key] = redactSensitive(cleaned[key]);
    }
  }
  return cleaned;
});

const isProduction = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  silent: isTest && !process.env.LOG_LEVEL,
  format: winston.format.combine(
    winston.format.timestamp(),
    redactFormat(),
    isProduction
      ? winston.format.json()
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaStr =
              Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
            return `${timestamp} [${level}] ${message}${metaStr}`;
          }),
        ),
  ),
  transports: [new winston.transports.Console()],
});

export default logger;
