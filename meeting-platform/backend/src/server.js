import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initFirebaseAdmin } from './config/firebase.js';
import { initializeSockets } from './sockets/index.js';
import { logger } from './utils/logger.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  logger.info('Initializing Backend Server with WebRTC & Socket.IO...');

  // Initialize Firebase Admin SDK
  initFirebaseAdmin();

  // Connect to MongoDB
  await connectDB();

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

  server.listen(PORT, () => {
    logger.info(`Backend server running on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  logger.error(`Failed to start server: ${err.message}`);
  process.exit(1);
});
