import type {
  LlmGateway,
  LlmMessage,
  LlmMessageParam,
  LlmStreamEvent,
  LlmTurn,
  LlmTurnRequest,
} from '../../src/modules/chat/agent/llm.js';

export interface ScriptedTurn {
  text?: string;
  toolUses?: Array<{ id: string; name: string; input: unknown }>;
  stopReason?: 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal' | 'model_context_window_exceeded';
  error?: Error;
  usage?: Partial<Record<'input_tokens' | 'cache_read_input_tokens' | 'cache_creation_input_tokens', number>>;
}

// Each call plays the next scripted turn and keeps a copy of the request, so tests can inspect
// what the loop sent to the model (history, tool results, tool_choice).
export class FakeLlm implements LlmGateway {
  readonly model = 'fake-model';
  readonly requests: Array<LlmTurnRequest & { messages: LlmMessageParam[] }> = [];
  private readonly script: ScriptedTurn[];

  constructor(script: ScriptedTurn[]) {
    this.script = [...script];
  }

  streamTurn(request: LlmTurnRequest, signal: AbortSignal): LlmTurn {
    this.requests.push(structuredClone(request));
    const turn = this.script.shift() ?? { text: 'fim do roteiro' };

    const content: unknown[] = [];
    if (turn.text) content.push({ type: 'text', text: turn.text, citations: null });
    for (const use of turn.toolUses ?? [])
      content.push({ type: 'tool_use', id: use.id, name: use.name, input: use.input });

    const message = {
      id: `msg_${this.requests.length}`,
      type: 'message',
      role: 'assistant',
      model: this.model,
      content,
      stop_reason: turn.stopReason ?? (turn.toolUses?.length ? 'tool_use' : 'end_turn'),
      stop_sequence: null,
      usage: {
        input_tokens: 100,
        output_tokens: 20,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
        ...turn.usage,
      },
    } as unknown as LlmMessage;

    async function* events(): AsyncGenerator<LlmStreamEvent> {
      if (turn.error) throw turn.error;
      for (const chunk of (turn.text ?? '').match(/.{1,5}/gs) ?? []) {
        if (signal.aborted) throw new Error('aborted');
        yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: chunk } } as LlmStreamEvent;
      }
    }

    return {
      events: events(),
      finalMessage: async () => {
        if (turn.error) throw turn.error;
        return message;
      },
    };
  }
}
