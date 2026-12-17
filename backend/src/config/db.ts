import mongoose from 'mongoose';
import { config } from './index.js';

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log('MongoDB connected');
  });

  mongoose.connection.on('error', (error) => {
    console.error('MongoDB connection error:', error);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
  });

  const gracefulShutdown = async (signal: string): Promise<void> => {
    try {
      await mongoose.connection.close();
      console.log(`MongoDB connection closed on ${signal}`);
      process.exit(0);
    } catch (error) {
      console.error(`Error closing MongoDB connection on ${signal}:`, error);
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
}

export async function connectDB(): Promise<void> {
  registerConnectionListeners();
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });
}

export const connectDatabase = connectDB;
