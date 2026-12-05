import { pino } from 'pino';

// Created before the env is validated, so a bad env can still be logged; server.ts then applies LOG_LEVEL.
export const logger = pino({ level: process.env.NODE_ENV === 'test' ? 'silent' : 'info' });

export type Logger = typeof logger;
