import mongoose from 'mongoose';

const DUPLICATE_KEY = 11000;

export function isDuplicateKeyError(error: unknown, field?: string): boolean {
  if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== DUPLICATE_KEY) return false;
  if (field === undefined) return true;
  const keyPattern = (error as { keyPattern?: Record<string, unknown> }).keyPattern;
  return keyPattern !== undefined && field in keyPattern;
}
