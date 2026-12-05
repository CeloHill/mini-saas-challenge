import { z } from 'zod';
import { objectIdSchema } from '../../shared/validation.js';

export const chatInputSchema = z.object({
  message: z.string().trim().min(1, 'Escreva uma mensagem.').max(2000, 'Mensagem muito longa (máx. 2000 caracteres).'),
  conversationId: objectIdSchema.optional(),
});

export type ChatInput = z.output<typeof chatInputSchema>;
