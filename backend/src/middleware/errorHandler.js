import logger from '../utils/logger.js';

/**
 * Structured application error that maps cleanly to API error responses.
 */
export class AppError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Catch-all 404 handler for unmatched routes.
 */
export function notFoundHandler(req, _res, next) {
  next(
    new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`),
  );
}

/**
 * Centralized Express error handler normalizing all responses to:
 * { status, code, message, details }
 */
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected server error occurred.';
  let details = null;

  if (err instanceof AppError) {
    status = err.status;
    code = err.code;
    message = err.message;
    details = err.details ?? null;
  } else if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Uploaded file exceeds the 5 MiB maximum allowed size.';
    } else {
      status = 400;
      code = 'UPLOAD_ERROR';
      message = err.message || 'Invalid file upload.';
    }
  } else if (err?.type === 'entity.too.large' || err?.status === 413) {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request payload exceeds the maximum allowed size.';
  } else if (err instanceof SyntaxError && err?.status === 400 && 'body' in err) {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body.';
  } else if (typeof err?.status === 'number' && err.status >= 400 && err.status < 600) {
    status = err.status;
    code = err.code || 'REQUEST_ERROR';
    message = err.message || 'Request failed.';
    details = err.details ?? null;
  }

  logger.error('Request error', {
    method: req.method,
    path: req.originalUrl,
    status,
    code,
    errorMessage: err instanceof Error ? err.message : String(err),
  });

  res.status(status).json({
    status,
    code,
    message,
    details,
  });
}
