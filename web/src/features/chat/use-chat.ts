import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, rawRequest } from '@/lib/api/client';
import { chatApi } from '@/lib/api/endpoints';
import type { ChatStreamEvent, StoredMessage } from '@/lib/api/types';
import { readSseStream } from '@/lib/sse';
import type { ToolActivity } from './tool-chip';

export type ChatItemStatus = 'streaming' | 'complete' | 'aborted' | 'error';

export interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: ChatItemStatus;
  tools: ToolActivity[];
  phase?: 'thinking' | 'calling_tools';
  error?: string;
}

const DROPPED = 'A conexão caiu antes do fim da resposta. Tente de novo.';
const LOAD_FAILED = 'Não foi possível carregar a conversa.';

function fromStored(message: StoredMessage): ChatItem {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    status: message.status,
    tools: message.toolCalls.map((call, index) => ({
      id: `${message.id}-${index}`,
      name: call.name,
      input: call.input,
      state: call.ok ? 'ok' : 'error',
      summary: call.summary,
    })),
    error: message.status === 'error' ? 'A resposta não foi concluída.' : undefined,
  };
}

interface UseChatOptions {
  onConversation?(conversationId: string): void;
  onSettled?(): void;
}

// The conversation id lives in a ref that changes the instant the `conversation` event arrives,
// before the URL does, so the page does not reload the conversation it has just created.
export function useChat({ onConversation, onSettled }: UseChatOptions = {}) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const conversationRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadToken = useRef(0);
  const callbacks = useRef({ onConversation, onSettled });
  useLayoutEffect(() => {
    callbacks.current = { onConversation, onSettled };
  });

  useEffect(() => () => abortRef.current?.abort(), []);

  const patch = (id: string, change: (item: ChatItem) => ChatItem) =>
    setItems((current) => current.map((item) => (item.id === id ? change(item) : item)));

  const send = useCallback(async (message: string) => {
    const text = message.trim();
    if (!text || abortRef.current) return;

    const assistantId = crypto.randomUUID();
    setItems((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', content: text, status: 'complete', tools: [] },
      { id: assistantId, role: 'assistant', content: '', status: 'streaming', tools: [], phase: 'thinking' },
    ]);
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let finished = false;

    const handle = (event: ChatStreamEvent) => {
      switch (event.type) {
        case 'conversation':
          conversationRef.current = event.conversationId;
          callbacks.current.onConversation?.(event.conversationId);
          break;
        case 'status':
          patch(assistantId, (item) => ({ ...item, phase: event.status }));
          break;
        case 'text_delta':
          patch(assistantId, (item) => ({ ...item, content: item.content + event.text }));
          break;
        case 'tool_start':
          patch(assistantId, (item) => ({
            ...item,
            tools: [...item.tools, { id: event.id, name: event.name, input: event.input, state: 'running' }],
          }));
          break;
        case 'tool_result':
          patch(assistantId, (item) => ({
            ...item,
            tools: item.tools.map((tool) =>
              tool.id === event.id ? { ...tool, state: event.ok ? 'ok' : 'error', summary: event.summary } : tool,
            ),
          }));
          break;
        case 'done':
          finished = true;
          patch(assistantId, (item) => ({ ...item, status: 'complete', phase: undefined }));
          break;
        case 'error':
          finished = true;
          patch(assistantId, (item) => ({ ...item, status: 'error', phase: undefined, error: event.message }));
          break;
      }
    };

    try {
      const response = await rawRequest('/chat', {
        method: 'POST',
        body: { message: text, ...(conversationRef.current ? { conversationId: conversationRef.current } : {}) },
        headers: { Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      await readSseStream(response, ({ event, data }) => {
        try {
          handle({ type: event, ...JSON.parse(data) } as ChatStreamEvent);
        } catch {
          // A malformed event must not break the conversation.
        }
      });
      if (!finished) patch(assistantId, (item) => ({ ...item, status: 'error', phase: undefined, error: DROPPED }));
    } catch (error) {
      if (controller.signal.aborted) {
        patch(assistantId, (item) => ({ ...item, status: 'aborted', phase: undefined }));
      } else {
        const message = error instanceof ApiError ? error.message : DROPPED;
        patch(assistantId, (item) => ({ ...item, status: 'error', phase: undefined, error: message }));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      callbacks.current.onSettled?.();
    }
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    loadToken.current++;
    conversationRef.current = null;
    setItems([]);
    setLoadingHistory(false);
    setLoadError(null);
  }, []);

  // False only when the conversation does not exist. Any other failure (API restarting, network)
  // keeps the conversation selected and sets loadError, so the page can offer a retry.
  const load = useCallback(async (conversationId: string): Promise<boolean> => {
    abortRef.current?.abort();
    const token = ++loadToken.current;
    conversationRef.current = conversationId;
    setItems([]);
    setLoadingHistory(true);
    setLoadError(null);
    try {
      const { items: messages } = await chatApi.messages(conversationId);
      if (token !== loadToken.current) return true;
      setItems(messages.map(fromStored));
      return true;
    } catch (error) {
      if (token !== loadToken.current) return true;
      if (error instanceof ApiError && error.status === 404) {
        conversationRef.current = null;
        return false;
      }
      setLoadError(error instanceof ApiError ? error.message : LOAD_FAILED);
      return true;
    } finally {
      if (token === loadToken.current) setLoadingHistory(false);
    }
  }, []);

  return { items, streaming, loadingHistory, loadError, send, stop, reset, load, conversationRef };
}
