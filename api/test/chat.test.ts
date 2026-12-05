import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { buildContainer } from '../src/container.js';
import type { LlmGateway } from '../src/modules/chat/agent/llm.js';
import { MessageModel } from '../src/modules/chat/message.model.js';
import { runAsSystem } from '../src/shared/tenancy/tenant-context.js';
import {
  withSession,
  createProduct,
  makeApp,
  registerAdmin,
  registerMember,
  testEnv,
  type Session,
} from './helpers/app.js';
import { clearDatabase } from './helpers/db.js';
import { FakeLlm } from './helpers/fake-llm.js';

function parseSse(raw: string): Array<{ event: string; data: Record<string, unknown> }> {
  return raw
    .split('\n\n')
    .map((frame) => frame.split('\n').filter((line) => line !== '' && !line.startsWith(':')))
    .filter((lines) => lines.length > 0)
    .map((lines) => ({
      event: lines.find((l) => l.startsWith('event: '))!.slice(7),
      data: JSON.parse(lines.find((l) => l.startsWith('data: '))!.slice(6)),
    }));
}

const searchThenAnswer = () =>
  new FakeLlm([
    { toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'cafe' } }] },
    { text: 'Temos o **Café Mantiqueira** por R$ 54,90.' },
  ]);

let admin: Session;
let member: Session;

beforeEach(async () => {
  await clearDatabase();
});

async function setup(llm: FakeLlm | null) {
  const app = makeApp({ llm });
  admin = await registerAdmin(app, 'Casa Verde');
  member = await registerMember(app, admin.inviteCode!);
  await createProduct(app, admin, { name: 'Café Mantiqueira', price: 54.9, category: 'Cafés' });
  return app;
}

describe('POST /chat', () => {
  it('without a stream Accept header, responds with JSON holding the agent reply and the tools used', async () => {
    const llm = searchThenAnswer();
    const app = await setup(llm);
    const res = await request(app).post('/chat').set(withSession(member)).send({ message: 'Tem café?' });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject({
      conversationId: expect.any(String),
      reply: 'Temos o **Café Mantiqueira** por R$ 54,90.',
      toolCalls: [{ name: 'search_products', ok: true, summary: '1 produto encontrado' }],
      stopReason: 'end_turn',
    });
    // The system prompt is built with the authenticated user's company name.
    expect(llm.requests[0]!.system).toContain('Casa Verde');
  });

  it('with Accept: text/event-stream, responds over SSE with tool and text events', async () => {
    const app = await setup(searchThenAnswer());
    const res = await request(app)
      .post('/chat')
      .set(withSession(member))
      .set('Accept', 'text/event-stream')
      .send({ message: 'Tem café?' })
      .buffer(true)
      .parse((response, callback) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () => callback(null, body));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    const events = parseSse(res.body as string);
    const types = events.map((e) => e.event);
    expect(types[0]).toBe('conversation');
    expect(types).toEqual(expect.arrayContaining(['tool_start', 'tool_result', 'text_delta']));
    expect(types.at(-1)).toBe('done');
    const text = events
      .filter((e) => e.event === 'text_delta')
      .map((e) => e.data.text)
      .join('');
    expect(text).toBe('Temos o **Café Mantiqueira** por R$ 54,90.');
  });

  it('persists the conversation and resends the history with the next message', async () => {
    const llm = new FakeLlm([{ text: 'Olá! Posso ajudar com o catálogo.' }, { text: 'Claro.' }]);
    const app = await setup(llm);
    const first = await request(app).post('/chat').set(withSession(member)).send({ message: 'Oi' });
    const second = await request(app)
      .post('/chat')
      .set(withSession(member))
      .send({ message: 'E o preço?', conversationId: first.body.conversationId });
    expect(second.status).toBe(200);
    expect(llm.requests[1]!.messages).toEqual([
      { role: 'user', content: 'Oi' },
      { role: 'assistant', content: 'Olá! Posso ajudar com o catálogo.' },
      { role: 'user', content: 'E o preço?' },
    ]);

    const history = await request(app)
      .get(`/chat/conversations/${first.body.conversationId}/messages`)
      .set(withSession(member));
    expect(history.body.items.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  });

  it('a long conversation opens on its latest 200 messages, oldest first', async () => {
    const app = await setup(new FakeLlm([{ text: 'Olá!' }]));
    const first = await request(app).post('/chat').set(withSession(member)).send({ message: 'Oi' });
    const conversationId = first.body.conversationId as string;
    const start = Date.now() + 1000;
    await runAsSystem('test', () =>
      MessageModel.insertMany(
        Array.from({ length: 250 }, (_, i) => ({
          companyId: member.companyId,
          conversationId,
          userId: member.userId,
          role: i % 2 ? 'assistant' : 'user',
          content: `mensagem ${i + 1}`,
          createdAt: new Date(start + i * 1000),
        })),
      ),
    );

    const history = await request(app).get(`/chat/conversations/${conversationId}/messages`).set(withSession(member));
    const contents = history.body.items.map((m: { content: string }) => m.content);
    expect(contents).toHaveLength(200);
    expect(contents[0]).toBe('mensagem 51');
    expect(contents.at(-1)).toBe('mensagem 250');
  });

  it('a question whose reply failed is not resent, so the model never sees an unanswered turn', async () => {
    const llm = new FakeLlm([{ error: new Error('boom') }, { text: 'Olá!' }]);
    const app = await setup(llm);
    await request(app).post('/chat').set(withSession(member)).send({ message: 'Pergunta abandonada' });
    const [conversation] = (await request(app).get('/chat/conversations').set(withSession(member))).body.items;

    await request(app).post('/chat').set(withSession(member)).send({ message: 'Oi', conversationId: conversation.id });
    expect(llm.requests[1]!.messages).toEqual([{ role: 'user', content: 'Oi' }]);
  });

  it('a conversation from another user (even in the same company) returns 404', async () => {
    const app = await setup(new FakeLlm([{ text: 'oi' }]));
    const first = await request(app).post('/chat').set(withSession(member)).send({ message: 'Oi' });
    const res = await request(app)
      .post('/chat')
      .set(withSession(admin))
      .send({ message: 'Oi', conversationId: first.body.conversationId });
    expect(res.status).toBe(404);
  });

  it('without a configured key, responds 503 with a clear instruction (before opening the stream)', async () => {
    const app = await setup(null);
    const res = await request(app)
      .post('/chat')
      .set(withSession(member))
      .set('Accept', 'text/event-stream')
      .send({ message: 'Oi' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('CHAT_NOT_CONFIGURED');
    expect(res.body.error.message).toMatch(/ANTHROPIC_API_KEY/);
    const status = await request(app).get('/chat/status').set(withSession(member));
    expect(status.body).toEqual({ configured: false });
  });

  it('validates the message', async () => {
    const app = await setup(new FakeLlm([]));
    const res = await request(app).post('/chat').set(withSession(member)).send({ message: '   ' });
    expect(res.status).toBe(400);
  });

  it('a provider failure over SSE becomes an error event and the reply is stored as an error', async () => {
    const app = await setup(new FakeLlm([{ error: new Error('boom') }]));
    const res = await request(app)
      .post('/chat')
      .set(withSession(member))
      .set('Accept', 'text/event-stream')
      .send({ message: 'Oi' })
      .buffer(true)
      .parse((response, callback) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () => callback(null, body));
      });
    const events = parseSse(res.body as string);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { code: 'INTERNAL_ERROR' } });
    const statuses = await runAsSystem('test', () => MessageModel.find({ role: 'assistant' }).lean());
    expect(statuses.map((m) => m.status)).toEqual(['error']);
  });

  it('a reply that fails after a tool call keeps what was looked up (with the input)', async () => {
    const llm = new FakeLlm([
      { toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'cafe' } }] },
      { error: new Error('boom') },
    ]);
    const app = await setup(llm);
    await request(app).post('/chat').set(withSession(member)).send({ message: 'Tem café?' });

    const [saved] = await runAsSystem('test', () => MessageModel.find({ role: 'assistant' }).lean());
    expect(saved).toMatchObject({
      status: 'error',
      toolCalls: [{ name: 'search_products', input: { query: 'cafe' }, ok: true, summary: '1 produto encontrado' }],
    });
  });
});

describe('shutdown', () => {
  it('waits for a reply in progress to be stored before the database closes', async () => {
    const llm = new FakeLlm([{ text: 'Olá!' }]);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    // Holds the model turn open until the test releases it.
    const gateway: LlmGateway = {
      model: llm.model,
      streamTurn(turnRequest, signal) {
        const turn = llm.streamTurn(turnRequest, signal);
        const events = (async function* () {
          await gate;
          yield* turn.events;
        })();
        return { ...turn, events };
      },
    };
    const container = buildContainer(testEnv, { llm: gateway });
    const app = createApp(container);
    const session = await registerAdmin(app);

    const reply = request(app)
      .post('/chat')
      .set(withSession(session))
      .send({ message: 'Oi' })
      .then((res) => res);
    await vi.waitFor(() => expect(llm.requests).toHaveLength(1));

    let drained = false;
    const drain = container.chatService.waitForReplies().then(() => (drained = true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(drained).toBe(false);

    release();
    await drain;
    const saved = await runAsSystem('test', () => MessageModel.find({ role: 'assistant' }).lean());
    expect(saved).toHaveLength(1);
    expect((await reply).status).toBe(200);
  });
});
