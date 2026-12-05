import type { LlmGateway, LlmMessageParam, LlmToolResultBlockParam, LlmToolUseBlock } from './llm.js';
import type { ToolContext, ToolRegistry } from './tools/tool-registry.js';

export interface ToolCallRecord {
  id: string;
  name: string;
  input: unknown;
  ok: boolean;
  summary: string;
}

export interface AgentUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AgentResult {
  reply: string;
  stopReason: string;
  toolCalls: ToolCallRecord[];
  usage: AgentUsage;
  iterations: number;
}

export type AgentEvent =
  | { type: 'status'; status: 'thinking' | 'calling_tools' }
  | { type: 'text_delta'; text: string }
  | { type: 'tool_start'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; name: string; ok: boolean; summary: string }
  | ({ type: 'done' } & AgentResult);

export interface AgentRunInput {
  gateway: LlmGateway;
  tools: ToolRegistry;
  context: ToolContext;
  system: string;
  history: LlmMessageParam[];
  userMessage: string;
  maxIterations: number;
  signal: AbortSignal;
}

const REFUSAL_REPLY =
  'Desculpe, não posso ajudar com esse pedido. Posso ajudar com dúvidas sobre os produtos do catálogo.';
const TRUNCATED_NOTICE = '\n\n_(resposta interrompida por limite de tamanho)_';
const EMPTY_REPLY = 'Não consegui montar uma resposta agora. Pode reformular a pergunta?';
const CUT_OFF = new Set(['max_tokens', 'model_context_window_exceeded']);

// Each iteration streams one model turn. Tool calls from a turn run in parallel and their results go
// back in a single user message. The last iteration disables tools, so the loop always ends in text.
export async function* runAgent(input: AgentRunInput): AsyncGenerator<AgentEvent, AgentResult> {
  const messages: LlmMessageParam[] = [...input.history, { role: 'user', content: input.userMessage }];
  const toolCalls: ToolCallRecord[] = [];
  const usage: AgentUsage = { inputTokens: 0, outputTokens: 0 };
  let reply = '';
  let stopReason = 'end_turn';
  let iterations = 0;

  const emitText = function* (text: string): Generator<AgentEvent> {
    reply += text;
    yield { type: 'text_delta', text };
  };

  for (let iteration = 1; iteration <= input.maxIterations; iteration++) {
    iterations = iteration;
    const isLastIteration = iteration === input.maxIterations;
    yield { type: 'status', status: 'thinking' };

    const turn = input.gateway.streamTurn(
      { system: input.system, messages, tools: input.tools.definitions, toolChoice: isLastIteration ? 'none' : 'auto' },
      input.signal,
    );

    let iterationHasText = false;
    for await (const event of turn.events) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        let text = event.delta.text;
        if (!iterationHasText && reply.trim() !== '' && !reply.endsWith('\n')) text = `\n\n${text}`;
        iterationHasText = true;
        yield* emitText(text);
      }
    }

    const message = await turn.finalMessage();
    usage.inputTokens +=
      message.usage.input_tokens +
      (message.usage.cache_read_input_tokens ?? 0) +
      (message.usage.cache_creation_input_tokens ?? 0);
    usage.outputTokens += message.usage.output_tokens;
    stopReason = message.stop_reason ?? 'end_turn';

    // A refused turn never runs its tools: their input may be cut off.
    if (stopReason === 'refusal') {
      if (reply.trim() === '') yield* emitText(REFUSAL_REPLY);
      break;
    }

    const toolUses = message.content.filter((block): block is LlmToolUseBlock => block.type === 'tool_use');

    // Tools run only when the turn ended asking for them; a cut-off turn may carry truncated input.
    if (stopReason !== 'tool_use' || toolUses.length === 0) {
      if (CUT_OFF.has(stopReason)) yield* emitText(TRUNCATED_NOTICE);
      break;
    }

    // The assistant content goes back unchanged, thinking blocks included, as tool use requires.
    messages.push({ role: 'assistant', content: message.content });
    yield { type: 'status', status: 'calling_tools' };
    for (const call of toolUses) yield { type: 'tool_start', id: call.id, name: call.name, input: call.input };

    const outcomes = await Promise.all(
      toolUses.map((call) => input.tools.execute(call.name, call.input, input.context)),
    );

    const results: LlmToolResultBlockParam[] = [];
    for (const [index, call] of toolUses.entries()) {
      const outcome = outcomes[index]!;
      toolCalls.push({ id: call.id, name: call.name, input: call.input, ok: outcome.ok, summary: outcome.summary });
      results.push({ type: 'tool_result', tool_use_id: call.id, content: outcome.content, is_error: !outcome.ok });
      yield { type: 'tool_result', id: call.id, name: call.name, ok: outcome.ok, summary: outcome.summary };
    }
    messages.push({ role: 'user', content: results });
  }

  if (reply.trim() === '') yield* emitText(EMPTY_REPLY);

  const result: AgentResult = { reply, stopReason, toolCalls, usage, iterations };
  yield { type: 'done', ...result };
  return result;
}
