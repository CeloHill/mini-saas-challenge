import type { AuthContext } from '../../shared/auth/auth-context.js';
import { NotFoundError, ServiceUnavailableError } from '../../shared/errors/app-error.js';
import { logger } from '../../shared/logger.js';
import type { CompanyRepository } from '../companies/company.repository.js';
import { runAgent, type AgentEvent, type AgentResult, type ToolCallRecord } from './agent/agent-loop.js';
import { toLlmAppError, type LlmGateway, type LlmMessageParam } from './agent/llm.js';
import { buildSystemPrompt } from './agent/system-prompt.js';
import type { ToolRegistry } from './agent/tools/tool-registry.js';
import type { ChatInput } from './chat.schemas.js';
import type { ConversationRepository, ConversationView } from './conversation.repository.js';
import type { MessageRepository, MessageView } from './message.repository.js';
import type { MessageStatus } from './message.model.js';

export type ChatEvent = { type: 'conversation'; conversationId: string; title: string } | AgentEvent;

export interface ChatSession {
  conversation: ConversationView;
  run(signal: AbortSignal): AsyncGenerator<ChatEvent>;
}

export interface ChatServiceDeps {
  conversations: ConversationRepository;
  messages: MessageRepository;
  companies: CompanyRepository;
  tools: ToolRegistry;
  gateway: LlmGateway | null;
  maxIterations: number;
  historyMessages: number;
}

// Only complete turns go back to the model: a question whose reply was aborted or failed is left out,
// so the model does not answer it again alongside the new one.
function toHistory(messages: MessageView[]): LlmMessageParam[] {
  const history: LlmMessageParam[] = [];
  for (const [index, question] of messages.entries()) {
    const answer = messages[index + 1];
    if (question.role !== 'user' || answer?.role !== 'assistant' || answer.content.trim() === '') continue;
    history.push({ role: 'user', content: question.content }, { role: 'assistant', content: answer.content });
  }
  return history;
}

export class ChatService {
  private repliesInProgress = 0;
  private waitingForReplies: Array<() => void> = [];

  constructor(private readonly deps: ChatServiceDeps) {}

  // Shutdown waits on this, so a reply cut by the shutdown is stored before the database closes.
  waitForReplies(): Promise<void> {
    if (this.repliesInProgress === 0) return Promise.resolve();
    return new Promise((resolve) => this.waitingForReplies.push(resolve));
  }

  get isConfigured(): boolean {
    return this.deps.gateway !== null;
  }

  // Everything that can fail with an HTTP status (missing key, unknown conversation) runs here,
  // before the stream opens.
  async start(auth: AuthContext, input: ChatInput): Promise<ChatSession> {
    const gateway = this.deps.gateway;
    if (!gateway) {
      throw new ServiceUnavailableError(
        'CHAT_NOT_CONFIGURED',
        'O chat precisa de uma chave da Anthropic: defina ANTHROPIC_API_KEY no arquivo .env e reinicie a API.',
      );
    }

    const conversation = input.conversationId
      ? await this.deps.conversations.findForUser(auth.companyId, auth.userId, input.conversationId)
      : await this.deps.conversations.create(auth.companyId, auth.userId, input.message.slice(0, 60));
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');

    const [history, company] = await Promise.all([
      this.deps.messages.recentComplete(auth.companyId, conversation.id, this.deps.historyMessages),
      this.deps.companies.findById(auth.companyId),
    ]);

    await this.deps.messages.create(auth.companyId, {
      conversationId: conversation.id,
      userId: auth.userId,
      role: 'user',
      content: input.message,
      status: 'complete',
    });

    const system = buildSystemPrompt(company?.name ?? 'sua empresa');
    return {
      conversation,
      run: (signal) => this.run(auth, conversation, gateway, system, toHistory(history), input.message, signal),
    };
  }

  private async *run(
    auth: AuthContext,
    conversation: ConversationView,
    gateway: LlmGateway,
    system: string,
    history: LlmMessageParam[],
    userMessage: string,
    signal: AbortSignal,
  ): AsyncGenerator<ChatEvent> {
    yield { type: 'conversation', conversationId: conversation.id, title: conversation.title };

    let status: MessageStatus = 'error';
    let partialReply = '';
    const partialTools: ToolCallRecord[] = [];
    const toolInputs = new Map<string, unknown>();
    let result: AgentResult | undefined;

    this.repliesInProgress++;
    try {
      for await (const event of runAgent({
        gateway,
        tools: this.deps.tools,
        context: { companyId: auth.companyId, userId: auth.userId },
        system,
        history,
        userMessage,
        maxIterations: this.deps.maxIterations,
        signal,
      })) {
        if (event.type === 'text_delta') partialReply += event.text;
        if (event.type === 'tool_start') toolInputs.set(event.id, event.input);
        if (event.type === 'tool_result') {
          const input = toolInputs.get(event.id) ?? null;
          partialTools.push({ id: event.id, name: event.name, input, ok: event.ok, summary: event.summary });
        }
        if (event.type === 'done') result = event;
        yield event;
      }
      status = 'complete';
    } catch (error) {
      if (signal.aborted) {
        status = 'aborted';
        return;
      }
      throw toLlmAppError(error, gateway.model);
    } finally {
      // In finally, so interrupted and failed replies are stored too, marked so they never go back to the model.
      await this.persistAssistant(auth, conversation.id, gateway.model, status, result, partialReply, partialTools);
      if (--this.repliesInProgress === 0) for (const resolve of this.waitingForReplies.splice(0)) resolve();
    }
  }

  private async persistAssistant(
    auth: AuthContext,
    conversationId: string,
    model: string,
    status: MessageStatus,
    result: AgentResult | undefined,
    partialReply: string,
    partialTools: ToolCallRecord[],
  ): Promise<void> {
    try {
      await this.deps.messages.create(auth.companyId, {
        conversationId,
        userId: auth.userId,
        role: 'assistant',
        content: result?.reply ?? partialReply,
        status,
        toolCalls: (result?.toolCalls ?? partialTools).map((t) => ({
          name: t.name,
          input: t.input,
          ok: t.ok,
          summary: t.summary,
        })),
        model,
        stopReason: result?.stopReason ?? null,
        usage: result?.usage ?? { inputTokens: 0, outputTokens: 0 },
      });
      await this.deps.conversations.touch(auth.companyId, conversationId);
    } catch (error) {
      logger.error({ err: error, conversationId }, 'failed to persist assistant message');
    }
  }

  listConversations(auth: AuthContext): Promise<ConversationView[]> {
    return this.deps.conversations.listForUser(auth.companyId, auth.userId);
  }

  async listMessages(auth: AuthContext, conversationId: string): Promise<MessageView[]> {
    const conversation = await this.deps.conversations.findForUser(auth.companyId, auth.userId, conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    return this.deps.messages.listForConversation(auth.companyId, conversation.id);
  }
}
