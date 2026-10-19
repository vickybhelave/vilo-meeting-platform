import { errorResponse } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export const notFound = (req, res, next) => {
  // Only intercept API endpoints so frontend routes and assets pass through cleanly
  if (req.originalUrl.startsWith('/api') || req.path.startsWith('/api')) {
    const error = new Error(`Not Found - ${req.originalUrl}`);
    res.status(404);
    return next(error);
  }
  // Let Vite / static frontend handle non-API routes
  next();
};

export const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  logger.error(`API Error: ${err.message}`, err.stack);

  return errorResponse(
    res,
    err.message || 'Internal Server Error',
    statusCode,
    process.env.NODE_ENV === 'production' ? null : err.stack
  );
};
