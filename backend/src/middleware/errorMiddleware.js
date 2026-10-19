import { errorResponse } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export const notFound = (req, res, next) => {
  // Only intercept API endpoints so frontend routes and assets pass through cleanly
  const url = req.originalUrl || req.url || req.path;
  if (url.startsWith('/api')) {
    const error = new Error(`Not Found - ${url}`);
    res.status(404);
    return next(error);
  }
  // Let Vite / static frontend handle non-API routes
  next();
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const url = req.originalUrl || req.url || req.path || '';
  if (!url.startsWith('/api')) {
    return next(err);
  }

  const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  logger.error(`API Error: ${err.message}`, err.stack);

  return errorResponse(
    res,
    err.message || 'Internal Server Error',
    statusCode,
    process.env.NODE_ENV === 'production' ? null : err.stack
  );
};
