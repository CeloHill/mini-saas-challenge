import { Router, type RequestHandler } from 'express';
import type { ChatController } from './chat.controller.js';

// No role check: the brief lets both admins and users use the chat.
export function chatRoutes(controller: ChatController, limiter: RequestHandler): Router {
  const router = Router();
  router.post('/', limiter, controller.chat);
  router.get('/status', controller.status);
  router.get('/conversations', controller.listConversations);
  router.get('/conversations/:id/messages', controller.listMessages);
  return router;
}
