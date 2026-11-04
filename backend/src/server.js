import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initFirebaseAdmin } from './config/firebase.js';
import { validateEnvironment } from './config/env.js';
import { initializeSockets } from './sockets/index.js';
import { checkStartingSoonMeetings } from './services/notificationService.js';
import { processScheduledMissedMeetings } from './services/meetingService.js';
import { logger } from './utils/logger.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  logger.info('Initializing Backend Server with WebRTC & Socket.IO...');

  // Validate environment variables
  validateEnvironment();

  // Initialize Firebase Admin SDK
  initFirebaseAdmin();

  // Connect to MongoDB
  await connectDB();

  // Recover and drain any persistent Write-Ahead Log (WAL) audio spools
  try {
    const { recoverSpoolOnStartup } = await import('./services/audioSpoolService.js');
    recoverSpoolOnStartup().catch((err) => {
      logger.warn(`[Spool Recovery] Startup recovery note: ${err.message}`);
    });
  } catch (spoolErr) {
    logger.warn(`[Spool Recovery] Startup module load note: ${spoolErr.message}`);
  }

  // Resume any unfinished meeting summaries interrupted by server restarts
  try {
    const { resumeUnfinishedMeetingSummaries } = await import('./services/aiSummaryService.js');
    resumeUnfinishedMeetingSummaries().catch((err) => {
      logger.warn(`[Summary Resume] Startup check note: ${err.message}`);
    });
  } catch (resErr) {
    logger.warn(`[Summary Resume] Startup module load note: ${resErr.message}`);
  }

  // Ensure default app releases exist
  try {
    const { ensureDefaultAppReleasesSeeded } = await import('./controllers/downloadController.js');
    await ensureDefaultAppReleasesSeeded();
  } catch (seedErr) {
    logger.warn(`[App Releases] Seeding error notice: ${seedErr.message}`);
  }

  // Idempotently backfill & sync user directory
  try {
    const { migrateAndSyncUsers } = await import('./utils/migrateUsers.js');
    migrateAndSyncUsers().catch((err) => {
      logger.warn(`[User Migration] Startup sync note: ${err.message}`);
    });
  } catch (migErr) {
    logger.warn(`[User Migration] Module load note: ${migErr.message}`);
  }

  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  initializeSockets(io);

  // Start background audio retry drainer for rate-limit resilient transcription
  try {
    const { startBackgroundRetryWorker } = await import('./services/sttService.js');
    startBackgroundRetryWorker(io);
  } catch (workerErr) {
    logger.warn(`[STT Worker] Notice starting retry worker: ${workerErr.message}`);
  }

  setInterval(() => {
    checkStartingSoonMeetings().catch((err) => {
      logger.warn(`[Meeting Notification] Starting soon check notice: ${err.message}`);
    });
    processScheduledMissedMeetings().catch((err) => {
      logger.warn(`[Missed Meeting Scheduler] Check notice: ${err.message}`);
    });
  }, 60000);

  // Startup recovery
  setTimeout(() => {
    processScheduledMissedMeetings().catch((err) => {
      logger.warn(`[Missed Meeting Scheduler] Startup recovery notice: ${err.message}`);
    });
  }, 5000);

  server.listen(PORT, () => {
    logger.info(`Backend server running on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  logger.error(`Failed to start server: ${err.message}`);
  process.exit(1);
});
