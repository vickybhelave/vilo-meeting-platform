import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import meetingRoutes from './routes/meetingRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import pollRoutes from './routes/pollRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import translationRoutes from './routes/translationRoutes.js';
import downloadRoutes from './routes/downloadRoutes.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';
import { getDbStatus } from './config/db.js';

const app = express();

// CORS configuration
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

// Body parsers with generous limit for avatar uploads
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Middleware: Normalize API calls missing the '/api' prefix (resilience against misconfigured client base URLs)
app.use((req, res, next) => {
  const isApiRequest =
    req.method !== 'GET' ||
    Boolean(req.headers.authorization) ||
    Boolean(req.headers['content-type']?.includes('application/json')) ||
    Boolean(req.headers['accept']?.includes('application/json')) ||
    Boolean(req.xhr);

  if (isApiRequest && !req.url.startsWith('/api')) {
    const apiEndpoints = [
      '/meetings',
      '/auth',
      '/users',
      '/notifications',
      '/search',
      '/polls',
      '/analytics',
      '/admin',
      '/translation',
      '/downloads',
    ];
    const match = apiEndpoints.some(
      (prefix) => req.path === prefix || req.path.startsWith(prefix + '/')
    );
    if (match) {
      req.url = '/api' + req.url;
    }
  }
  next();
});

// Health Check API
app.get(['/api/health', '/health'], (req, res) => {
  const dbStatus = getDbStatus();
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    database: {
      connected: dbStatus.connected,
      state: dbStatus.state === 1 ? 'connected' : 'disconnected',
    },
  });
});

// Mount modular routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/polls', pollRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/translation', translationRoutes);
app.use('/api/downloads', downloadRoutes);

// Error handling middleware (only intercepts unmatched /api routes)
app.use('/api', notFound);
app.use(errorHandler);

export default app;
