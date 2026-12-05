import Anthropic from '@anthropic-ai/sdk';
import {
  AppError,
  ServiceUnavailableError,
  TooManyRequestsError,
  UpstreamError,
} from '../../../shared/errors/app-error.js';

export type LlmMessageParam = Anthropic.Beta.BetaMessageParam;
export type LlmMessage = Anthropic.Beta.BetaMessage;
export type LlmTool = Anthropic.Beta.BetaTool;
export type LlmStreamEvent = Anthropic.Beta.BetaRawMessageStreamEvent;
export type LlmToolUseBlock = Anthropic.Beta.BetaToolUseBlock;
export type LlmToolResultBlockParam = Anthropic.Beta.BetaToolResultBlockParam;

export interface LlmTurnRequest {
  system: string;
  messages: LlmMessageParam[];
  tools: LlmTool[];
  toolChoice: 'auto' | 'none';
}

export interface LlmTurn {
  events: AsyncIterable<LlmStreamEvent>;
  finalMessage(): Promise<LlmMessage>;
}

// The agent loop depends only on this port: tests plug in a scripted fake, and another
// provider would be one more adapter without touching the loop.
export interface LlmGateway {
  readonly model: string;
  streamTurn(request: LlmTurnRequest, signal: AbortSignal): LlmTurn;
}

export interface AnthropicGatewayOptions {
  apiKey: string;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  maxTokens: number;
  refusalFallback: boolean;
}

export class AnthropicGateway implements LlmGateway {
  readonly model: string;
  private readonly client: Anthropic;
  private readonly options: AnthropicGatewayOptions;

  constructor(options: AnthropicGatewayOptions) {
    this.options = options;
    this.model = options.model;
    // The SDK already retries 429, 5xx and connection errors with backoff.
    this.client = new Anthropic({ apiKey: options.apiKey, maxRetries: 2, timeout: 120_000 });
  }

  streamTurn(request: LlmTurnRequest, signal: AbortSignal): LlmTurn {
    const stream = this.client.beta.messages.stream(
      {
        model: this.options.model,
        max_tokens: this.options.maxTokens,
        system: request.system,
        messages: request.messages,
        tools: request.tools,
        tool_choice: { type: request.toolChoice },
        output_config: { effort: this.options.effort },
        // On a policy refusal the server retries on the default fallback model within the same call.
        ...(this.options.refusalFallback
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
      },
      { signal },
    );
    return { events: stream, finalMessage: () => stream.finalMessage() };
  }
}

export function toLlmAppError(error: unknown, model: string): unknown {
  if (error instanceof AppError) return error;
  if (error instanceof Anthropic.AuthenticationError) {
    return new ServiceUnavailableError(
      'LLM_AUTH_FAILED',
      'A chave da Anthropic foi recusada. Confira ANTHROPIC_API_KEY.',
    );
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new ServiceUnavailableError(
      'LLM_PERMISSION_DENIED',
      'A chave da Anthropic não tem permissão para este modelo.',
    );
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new ServiceUnavailableError(
      'LLM_MODEL_NOT_FOUND',
      `Modelo "${model}" indisponível para esta chave. Ajuste ANTHROPIC_MODEL.`,
    );
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new TooManyRequestsError('O serviço de IA está com limite de uso atingido. Tente em instantes.');
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new UpstreamError('LLM_BAD_REQUEST', 'O serviço de IA recusou a requisição.');
  }
  if (error instanceof Anthropic.APIError) {
    return new UpstreamError('LLM_UNAVAILABLE', 'O serviço de IA está indisponível no momento. Tente novamente.', 503);
  }
  return error;
}
