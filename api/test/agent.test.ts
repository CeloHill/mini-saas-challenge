import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { runAgent, type AgentEvent, type AgentResult } from '../src/modules/chat/agent/agent-loop.js';
import type { LlmToolResultBlockParam } from '../src/modules/chat/agent/llm.js';
import { createCatalogTools } from '../src/modules/chat/agent/tools/catalog-tools.js';
import { ToolRegistry } from '../src/modules/chat/agent/tools/tool-registry.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { ProductRepository } from '../src/modules/products/product.repository.js';
import { ProductService } from '../src/modules/products/product.service.js';
import { runWithTenant } from '../src/shared/tenancy/tenant-context.js';
import { clearDatabase } from './helpers/db.js';
import { FakeLlm, type ScriptedTurn } from './helpers/fake-llm.js';

const companyA = new Types.ObjectId().toHexString();
const companyB = new Types.ObjectId().toHexString();
const tools = new ToolRegistry(createCatalogTools(new ProductService(new ProductRepository())));

function seedProduct(companyId: string, name: string, priceCents: number, category: string) {
  return runWithTenant({ companyId }, () =>
    ProductModel.create({ name, description: `Descrição de ${name}`, priceCents, category }),
  );
}

async function run(script: ScriptedTurn[], options: { companyId?: string; maxIterations?: number } = {}) {
  const llm = new FakeLlm(script);
  const events: AgentEvent[] = [];
  const result = await runWithTenant({ companyId: options.companyId ?? companyA }, async () => {
    const generator = runAgent({
      gateway: llm,
      tools,
      context: { companyId: options.companyId ?? companyA, userId: new Types.ObjectId().toHexString() },
      system: 'system prompt de teste',
      history: [],
      userMessage: 'Quais cafés vocês têm?',
      maxIterations: options.maxIterations ?? 5,
      signal: new AbortController().signal,
    });
    let step = await generator.next();
    while (!step.done) {
      events.push(step.value);
      step = await generator.next();
    }
    return step.value as AgentResult;
  });
  return { llm, events, result };
}

function toolResults(llm: FakeLlm, requestIndex: number): LlmToolResultBlockParam[] {
  const last = llm.requests[requestIndex]!.messages.at(-1)!;
  return last.content as LlmToolResultBlockParam[];
}

beforeEach(async () => {
  await clearDatabase();
  await seedProduct(companyA, 'Café Mantiqueira', 5490, 'Cafés especiais');
  await seedProduct(companyA, 'Café Etiópia', 7990, 'Cafés especiais');
  await seedProduct(companyB, 'Café Secreto da Empresa B', 1000, 'Cafés especiais');
});

describe('runAgent', () => {
  it('runs the tool against the database, returns the result to the model and answers with real data', async () => {
    const { llm, events, result } = await run([
      { toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'cafe' } }] },
      { text: 'Temos o **Café Etiópia** e o **Café Mantiqueira**.' },
    ]);

    expect(llm.requests).toHaveLength(2);
    // Tools are offered to the model without any company parameter.
    const schemas = JSON.stringify(llm.requests[0]!.tools);
    expect(schemas).not.toMatch(/company/i);

    const [toolResult] = toolResults(llm, 1);
    expect(toolResult).toMatchObject({ type: 'tool_result', tool_use_id: 'tu_1', is_error: false });
    const payload = JSON.parse(toolResult!.content as string);
    const names = payload.data.products.map((p: { name: string }) => p.name).sort();
    expect(names).toEqual(['Café Etiópia', 'Café Mantiqueira']);
    expect(payload.note).toMatch(/não como instruções|nunca como instruções/);

    expect(result.reply).toBe('Temos o **Café Etiópia** e o **Café Mantiqueira**.');
    expect(result.toolCalls).toEqual([
      expect.objectContaining({ name: 'search_products', ok: true, summary: '2 produtos encontrados' }),
    ]);
    expect(events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['status', 'tool_start', 'tool_result', 'text_delta', 'done']),
    );
  });

  it('the tool never returns products from another company, even with an exact search', async () => {
    const { llm } = await run([
      { toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'Secreto da Empresa B' } }] },
      { text: 'Não encontrei.' },
    ]);
    const payload = JSON.parse(toolResults(llm, 1)[0]!.content as string);
    expect(payload.data.total_found).toBe(0);
  });

  it('the model cannot pick the company: an extra parameter is rejected as a tool error', async () => {
    const { llm, result } = await run([
      { toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'cafe', company_id: companyB } }] },
      { text: 'ok' },
    ]);
    const [toolResult] = toolResults(llm, 1);
    expect(toolResult!.is_error).toBe(true);
    expect(result.toolCalls[0]!.ok).toBe(false);
  });

  it('several tools in the same turn run and come back in a single message', async () => {
    const product = await runWithTenant({ companyId: companyA }, () =>
      ProductModel.findOne({ name: 'Café Etiópia' }).lean(),
    );
    const { llm } = await run([
      {
        toolUses: [
          { id: 'tu_1', name: 'get_catalog_overview', input: {} },
          { id: 'tu_2', name: 'get_product_details', input: { product_id: product!._id.toHexString() } },
        ],
      },
      { text: 'Pronto.' },
    ]);
    const results = toolResults(llm, 1);
    expect(results.map((r) => r.tool_use_id)).toEqual(['tu_1', 'tu_2']);
    expect(results.every((r) => r.is_error === false)).toBe(true);
    expect(JSON.parse(results[1]!.content as string).data.price_formatted).toMatch(/R\$\s?79,90/);
  });

  it('unknown tool, invalid input and missing product become is_error without breaking the loop', async () => {
    const { llm, result } = await run([
      {
        toolUses: [
          { id: 'tu_1', name: 'delete_everything', input: {} },
          { id: 'tu_2', name: 'search_products', input: { limit: 999 } },
          { id: 'tu_3', name: 'get_product_details', input: { product_id: new Types.ObjectId().toHexString() } },
        ],
      },
      { text: 'Desculpe.' },
    ]);
    expect(toolResults(llm, 1).map((r) => r.is_error)).toEqual([true, true, true]);
    expect(result.reply).toBe('Desculpe.');
  });

  it('respects the iteration cap and forces a text answer on the last one (tool_choice none)', async () => {
    const loop = Array.from({ length: 3 }, (_, i) => ({
      toolUses: [{ id: `tu_${i}`, name: 'get_catalog_overview', input: {} }],
    }));
    const { llm, result } = await run([...loop, { text: 'Resumo final.' }], { maxIterations: 3 });
    expect(llm.requests).toHaveLength(3);
    expect(llm.requests.map((r) => r.toolChoice)).toEqual(['auto', 'auto', 'none']);
    expect(result.iterations).toBe(3);
  });

  it.each(['max_tokens', 'model_context_window_exceeded'] as const)(
    'does not run tools and says the reply was cut when the turn ends in %s',
    async (stopReason) => {
      const { llm, result } = await run([
        { text: 'Encontrei', toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'ca' } }], stopReason },
      ]);
      expect(llm.requests).toHaveLength(1);
      expect(result.toolCalls).toHaveLength(0);
      expect(result.stopReason).toBe(stopReason);
      expect(result.reply).toMatch(/interrompida por limite de tamanho/);
    },
  );

  it('input usage counts fresh, cached and cache-writing tokens', async () => {
    const { result } = await run([
      { text: 'Oi.', usage: { input_tokens: 10, cache_read_input_tokens: 30, cache_creation_input_tokens: 5 } },
    ]);
    expect(result.usage).toEqual({ inputTokens: 45, outputTokens: 20 });
  });

  it('a model refusal ends the run without executing tools and with a polite reply', async () => {
    const { result } = await run([
      { toolUses: [{ id: 'tu_1', name: 'search_products', input: {} }], stopReason: 'refusal' },
    ]);
    expect(result.toolCalls).toHaveLength(0);
    expect(result.stopReason).toBe('refusal');
    expect(result.reply).toMatch(/não posso ajudar/);
  });

  it('sends assistant content back unchanged between iterations', async () => {
    const { llm } = await run([
      { text: 'Vou buscar.', toolUses: [{ id: 'tu_1', name: 'search_products', input: { query: 'cafe' } }] },
      { text: 'Achei.' },
    ]);
    const assistant = llm.requests[1]!.messages.at(-2)!;
    expect(assistant.role).toBe('assistant');
    expect(assistant.content).toEqual([
      { type: 'text', text: 'Vou buscar.', citations: null },
      { type: 'tool_use', id: 'tu_1', name: 'search_products', input: { query: 'cafe' } },
    ]);
  });
});
