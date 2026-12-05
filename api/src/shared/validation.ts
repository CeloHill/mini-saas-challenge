import { z } from 'zod';
import { ValidationError } from './errors/app-error.js';

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      'Dados inválidos.',
      result.error.issues.map((issue) => ({
        field: issue.path.join('.') || null,
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export const EMAIL_MAX_LENGTH = 254;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export function isObjectIdString(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID.test(value);
}

export const objectIdSchema = z.string().regex(OBJECT_ID, 'Identificador inválido.');
