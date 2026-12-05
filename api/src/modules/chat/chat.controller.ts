import type { Request, Response } from 'express';
import { requireAuth } from '../../shared/auth/auth-context.js';
import { toAppError } from '../../shared/middlewares/error-handler.js';
import { openSse } from '../../shared/http/sse.js';
import { parseInput } from '../../shared/validation.js';
import type { AgentResult } from './agent/agent-loop.js';
import { chatInputSchema } from './chat.schemas.js';
import type { ChatService } from './chat.service.js';

export class ChatController {
  constructor(private readonly service: ChatService) {}

  // One endpoint, two formats: JSON by default, SSE with Accept: text/event-stream.
  // Both consume the same agent event generator.
  chat = async (req: Request, res: Response): Promise<void> => {
    const auth = requireAuth(req);
    const input = parseInput(chatInputSchema, req.body);
    // Only an explicit Accept turns streaming on: `*/*` (curl, Postman) gets JSON.
    const wantsStream = /\btext\/event-stream\b/i.test(req.get('accept') ?? '');
    res.vary('Accept');

    // `close` on the response, not the request, means the client went away. Listening before
    // `start` covers a client that leaves while the conversation is still being prepared.
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });

    const session = await this.service.start(auth, input);

    if (!wantsStream) {
      let result: AgentResult | undefined;
      for await (const event of session.run(abort.signal)) {
        if (event.type === 'done') result = event;
      }
      if (abort.signal.aborted || !result) return;
      res.json({
        conversationId: session.conversation.id,
        reply: result.reply,
        toolCalls: result.toolCalls.map(({ name, input: toolInput, ok, summary }) => ({
          name,
          input: toolInput,
          ok,
          summary,
        })),
        stopReason: result.stopReason,
        usage: result.usage,
      });
      return;
    }

    const sse = openSse(res);
    try {
      for await (const event of session.run(abort.signal)) {
        const { type, ...payload } = event;
        sse.send(type, payload);
      }
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status >= 500) req.log.error({ err: error }, 'chat stream failed');
      sse.send('error', { code: appError.code, message: appError.message });
    } finally {
      sse.close();
    }
  };

  listConversations = async (req: Request, res: Response): Promise<void> => {
    res.json({ items: await this.service.listConversations(requireAuth(req)) });
  };

  listMessages = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    res.json({ items: await this.service.listMessages(requireAuth(req), req.params.id) });
  };

  status = (_req: Request, res: Response): void => {
    res.json({ configured: this.service.isConfigured });
  };
}
