import mongoose from 'mongoose';
import logger from '../utils/logger.js';

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

/**
 * Return a safe, human-readable Mongoose connection status string.
 * @returns {'disconnected' | 'connected' | 'connecting' | 'disconnecting'}
 */
export function getDatabaseStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'disconnected';
}

/**
 * Connect to MongoDB using Mongoose without logging connection credentials.
 * @param {string} mongoUri
 */
export async function connectDatabase(mongoUri) {
  if (!mongoUri || typeof mongoUri !== 'string') {
    throw new Error('MONGO_URI is required to connect to MongoDB.');
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    logger.info('Connected to MongoDB');
    return mongoose.connection;
  } catch (error) {
    logger.error('Failed to connect to MongoDB', {
      reason: error instanceof Error ? error.message : 'Unknown connection error',
    });
    throw error;
  }
}

/**
 * Gracefully close the active MongoDB connection.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}
