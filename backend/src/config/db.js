import dotenv from 'dotenv';
dotenv.config();

import dns from 'dns';
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

// Configure reliable DNS servers to resolve MongoDB Atlas SRV & shard hostnames smoothly
try {
  dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch {
  // Use system default if setServers is restricted
}

let isConnected = false;

export const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

  if (!mongoUri) {
    logger.warn('MONGODB_URI (or MONGO_URI) is not defined in environment variables. Database features will operate with in-memory persistence until configured.');
    return false;
  }

  try {
    mongoose.connection.on('error', (err) => {
      if (mongoose.connection.readyState !== 1) {
        isConnected = false;
      }
      logger.warn(`[MongoDB] Connection pool notice: ${err?.message || err}`);
    });
    mongoose.connection.on('disconnected', () => {
      isConnected = false;
      logger.warn('[MongoDB] Connection disconnected, awaiting auto-reconnect...');
    });
    mongoose.connection.on('reconnected', () => {
      isConnected = true;
      logger.info('[MongoDB] Connection re-established successfully. Draining persistent audio spools...');
      import('../services/audioSpoolService.js')
        .then(({ drainAllSpools }) => drainAllSpools())
        .catch((err) => logger.warn(`[Audio Spool] Reconnect drain note: ${err.message}`));
    });

    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      family: 4, // Force IPv4 to prevent getaddrinfo ENOTFOUND issues on dual-stack networks
    });
    isConnected = true;
    logger.info(`MongoDB connected successfully to host: ${conn.connection.host}`);
    return true;
  } catch (error) {
    logger.error(`MongoDB connection failed: ${error.message}`);
    isConnected = false;
    return false;
  }
};
export const getDbStatus = () => {
  const ready = mongoose.connection.readyState === 1;
  return {
    connected: isConnected && ready,
    state: mongoose.connection.readyState,
  };
};
