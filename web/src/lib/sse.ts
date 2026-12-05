export interface SseMessage {
  event: string;
  data: string;
}

// EventSource only does GET and the chat needs a POST with a body, so the stream is read with fetch
// and parsed here. Chunks arrive at arbitrary boundaries, so the parser keeps the leftover between calls.
export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = '';
  let event = '';
  let data: string[] = [];

  const dispatch = () => {
    if (data.length > 0) onMessage({ event: event || 'message', data: data.join('\n') });
    event = '';
    data = [];
  };

  const processLine = (line: string) => {
    if (line === '') return dispatch();
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      // A \r at the end of the buffer may be the first half of a \r\n, so it waits for the next chunk.
      const lines = buffer.split(/\r\n|\n|\r(?!$)/);
      buffer = lines.pop() ?? '';
      for (const line of lines) processLine(line);
    },
    end() {
      buffer = '';
      event = '';
      data = [];
    },
  };
}

export async function readSseStream(response: Response, onMessage: (message: SseMessage) => void): Promise<void> {
  if (!response.body) throw new Error('Response has no body to stream.');
  const parser = createSseParser(onMessage);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      parser.push(value);
    }
  } finally {
    parser.end();
    reader.releaseLock();
  }
}
