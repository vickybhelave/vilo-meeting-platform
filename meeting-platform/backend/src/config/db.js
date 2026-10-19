import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

let isConnected = false;

export const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    logger.warn('MONGO_URI is not defined in environment variables. Database features will operate with in-memory persistence until configured.');
    return false;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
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
  return {
    connected: isConnected,
    state: mongoose.connection.readyState,
  };
};
