import { describe, expect, it } from 'vitest';
import { createSseParser, readSseStream, type SseMessage } from './sse';

function collect() {
  const messages: SseMessage[] = [];
  const parser = createSseParser((m) => messages.push(m));
  return { messages, parser };
}

describe('createSseParser', () => {
  it('reads events with name and data', () => {
    const { messages, parser } = collect();
    parser.push('event: text_delta\ndata: {"text":"Olá"}\n\n');
    expect(messages).toEqual([{ event: 'text_delta', data: '{"text":"Olá"}' }]);
  });

  it('reassembles lines split across chunks', () => {
    const { messages, parser } = collect();
    for (const chunk of ['eve', 'nt: tool_start\nda', 'ta: {"name":"search', '_products"}\n', '\n']) parser.push(chunk);
    expect(messages).toEqual([{ event: 'tool_start', data: '{"name":"search_products"}' }]);
  });

  it('delivers several events from one chunk, in order', () => {
    const { messages, parser } = collect();
    parser.push('event: a\ndata: 1\n\nevent: b\ndata: 2\n\nevent: c\ndata: 3\n\n');
    expect(messages.map((m) => m.event)).toEqual(['a', 'b', 'c']);
  });

  it('ignores heartbeat comments', () => {
    const { messages, parser } = collect();
    parser.push(': ping\n\n: ping\n\nevent: done\ndata: {}\n\n');
    expect(messages).toEqual([{ event: 'done', data: '{}' }]);
  });

  it('accepts CRLF, even with \\r and \\n in different chunks', () => {
    const { messages, parser } = collect();
    parser.push('event: status\r');
    parser.push('\ndata: {"status":"thinking"}\r\n\r\n');
    expect(messages).toEqual([{ event: 'status', data: '{"status":"thinking"}' }]);
  });

  it('joins multiple data lines with a line break', () => {
    const { messages, parser } = collect();
    parser.push('data: linha 1\ndata: linha 2\n\n');
    expect(messages).toEqual([{ event: 'message', data: 'linha 1\nlinha 2' }]);
  });

  it('preserves value spaces beyond the first one', () => {
    const { messages, parser } = collect();
    parser.push('event: text_delta\ndata:   recuo\n\n');
    expect(messages[0]?.data).toBe('  recuo');
  });

  it('discards an incomplete event at the end of the stream', () => {
    const { messages, parser } = collect();
    parser.push('event: text_delta\ndata: {"text":"meio"}\n');
    parser.end();
    expect(messages).toEqual([]);
  });
});

describe('readSseStream', () => {
  it('consumes a streaming Response with UTF-8 split across bytes', async () => {
    const bytes = new TextEncoder().encode('event: text_delta\ndata: {"text":"café"}\n\n');
    // Cuts in the middle of "é" (2 bytes in UTF-8).
    const cut = bytes.indexOf(0xc3) + 1;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    const messages: SseMessage[] = [];
    await readSseStream(new Response(body), (m) => messages.push(m));
    expect(JSON.parse(messages[0]!.data)).toEqual({ text: 'café' });
  });
});
