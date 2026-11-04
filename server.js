import dotenv from 'dotenv';
dotenv.config();

// Global resilience handlers for transient network/socket drops
process.on('unhandledRejection', (reason) => {
  console.warn('[Process] Unhandled Rejection intercepted:', reason?.message || reason);
});
process.on('uncaughtException', (error) => {
  console.warn('[Process] Uncaught Exception intercepted:', error?.message || error);
});

import http from 'http';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import backendApp from './backend/src/app.js';
import { connectDB } from './backend/src/config/db.js';
import { initFirebaseAdmin } from './backend/src/config/firebase.js';
import { validateEnvironment } from './backend/src/config/env.js';
import { initializeSockets } from './backend/src/sockets/index.js';
import { checkStartingSoonMeetings } from './backend/src/services/notificationService.js';
import { processScheduledMissedMeetings } from './backend/src/services/meetingService.js';

const PORT = process.env.PORT || 3000;

async function startServer() {
  console.log('[MeetFlow] Starting Real-Time Meeting Platform with WebRTC & Socket.IO...');

  // Validate environment variables
  validateEnvironment();

  // Initialize Firebase Admin SDK & connect database
  initFirebaseAdmin();
  await connectDB();

  // Recover and drain any persistent Write-Ahead Log (WAL) audio spools
  try {
    const { recoverSpoolOnStartup } = await import('./backend/src/services/audioSpoolService.js');
    recoverSpoolOnStartup().catch((err) => {
      console.warn('[Spool Recovery] Startup recovery note:', err.message);
    });
  } catch (spoolErr) {
    console.warn('[Spool Recovery] Startup module load note:', spoolErr.message);
  }

  // Resume any unfinished meeting summaries interrupted by server restarts
  try {
    const { resumeUnfinishedMeetingSummaries } = await import('./backend/src/services/aiSummaryService.js');
    resumeUnfinishedMeetingSummaries().catch((err) => {
      console.warn('[Summary Resume] Startup check note:', err.message);
    });
  } catch (resErr) {
    console.warn('[Summary Resume] Startup module load note:', resErr.message);
  }

  // Ensure default app releases exist
  try {
    const { ensureDefaultAppReleasesSeeded } = await import('./backend/src/controllers/downloadController.js');
    await ensureDefaultAppReleasesSeeded();
  } catch (seedErr) {
    console.warn('[App Releases] Startup seed note:', seedErr.message);
  }

  // Idempotently backfill & sync user directory
  try {
    const { migrateAndSyncUsers } = await import('./backend/src/utils/migrateUsers.js');
    migrateAndSyncUsers().catch((err) => {
      console.warn('[User Migration] Startup sync note:', err.message);
    });
  } catch (migErr) {
    console.warn('[User Migration] Module load note:', migErr.message);
  }

  const app = express();

  // Allow larger request bodies for cropped base64 avatar uploads
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Mount backend API routes under /api
  app.use(backendApp);

  // Create HTTP server
  const server = http.createServer(app);

  // Initialize Socket.IO with CORS
  const io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // Mount WebRTC signaling handlers
  initializeSockets(io);

  // Start background audio retry drainer for rate-limit resilient transcription
  try {
    const { startBackgroundRetryWorker } = await import('./backend/src/services/sttService.js');
    startBackgroundRetryWorker(io);
  } catch (workerErr) {
    console.warn('[STT Worker] Notice starting retry worker:', workerErr.message);
  }

  // Background checker for meetings starting soon and missed meetings
  setInterval(() => {
    checkStartingSoonMeetings().catch((err) => {
      console.warn('[Meeting Notification] Starting soon check notice:', err.message);
    });
    processScheduledMissedMeetings().catch((err) => {
      console.warn('[Missed Meeting Scheduler] Check notice:', err.message);
    });
  }, 60000);

  // Startup recovery: catch any missed checks while server was offline
  setTimeout(() => {
    processScheduledMissedMeetings().catch((err) => {
      console.warn('[Missed Meeting Scheduler] Startup recovery notice:', err.message);
    });
  }, 5000);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  } else {
    // Mount Vite dev server in middleware mode
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[MeetFlow] Server with WebRTC & Socket.IO is listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[MeetFlow] Failed to start server:', err);
});
