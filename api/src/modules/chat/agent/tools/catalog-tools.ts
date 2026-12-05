import { z } from 'zod';
import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { ProductDto } from '../../../products/product.mapper.js';
import { PRODUCT_SORTS } from '../../../products/product.schemas.js';
import type { ProductService } from '../../../products/product.service.js';
import { defineTool, type AgentTool } from './tool-registry.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function toToolProduct(product: ProductDto, descriptionLimit: number) {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    price_formatted: brl.format(product.price),
    description: truncate(product.description, descriptionLimit),
    has_image: Boolean(product.imageUrl),
  };
}

// Every tool takes companyId from the server and goes through the same ProductService as the HTTP routes.
export function createCatalogTools(products: ProductService): AgentTool[] {
  const searchProducts = defineTool({
    name: 'search_products',
    description:
      'Busca produtos no catálogo da empresa. Use palavras-chave curtas (1 ou 2 palavras): todas precisam aparecer no nome, categoria ou descrição, sem diferenciar acentos. ' +
      'Combine com categoria, faixa de preço (em reais) e ordenação. Sem filtros, lista os produtos mais recentes. ' +
      'Se não encontrar nada, tente sinônimos ou remova filtros antes de concluir que o produto não existe.',
    inputSchema: z
      .object({
        query: z.string().trim().max(100).optional().describe('Palavras-chave, ex.: "fone", "café etiópia".'),
        category: z
          .string()
          .trim()
          .max(60)
          .optional()
          .describe('Nome da categoria, como retornado por get_catalog_overview.'),
        min_price: z.number().min(0).optional().describe('Preço mínimo em reais.'),
        max_price: z.number().min(0).optional().describe('Preço máximo em reais.'),
        sort_by: z.enum(PRODUCT_SORTS).optional().describe('Ordenação: newest, price_asc, price_desc ou name_asc.'),
        limit: z.number().int().min(1).max(20).optional().describe('Quantidade máxima de produtos (padrão 8).'),
      })
      .strict(),
    async run(input, ctx) {
      const { items, total } = await products.search(ctx.companyId, {
        search: input.query,
        category: input.category,
        minPrice: input.min_price,
        maxPrice: input.max_price,
        sort: input.sort_by ?? 'newest',
        limit: input.limit ?? 8,
      });
      return {
        data: { total_found: total, returned: items.length, products: items.map((p) => toToolProduct(p, 280)) },
        summary:
          total === 0
            ? 'nenhum produto encontrado'
            : total === 1
              ? '1 produto encontrado'
              : `${total} produtos encontrados`,
      };
    },
  });

  const getProductDetails = defineTool({
    name: 'get_product_details',
    description: 'Retorna todos os dados de um produto específico pelo id obtido em search_products.',
    inputSchema: z.object({ product_id: z.string().trim().min(1).describe('Id do produto.') }).strict(),
    async run(input, ctx) {
      try {
        const product = await products.get(ctx.companyId, input.product_id);
        return { data: toToolProduct(product, 2000), summary: product.name };
      } catch (error) {
        if (error instanceof NotFoundError)
          throw new NotFoundError('Produto não encontrado no catálogo desta empresa.');
        throw error;
      }
    },
  });

  const getCatalogOverview = defineTool({
    name: 'get_catalog_overview',
    description:
      'Visão geral do catálogo: total de produtos e, por categoria, a quantidade e as faixas de preço. Use para descobrir quais categorias existem.',
    inputSchema: z.object({}).strict(),
    async run(_input, ctx) {
      const stats = await products.stats(ctx.companyId);
      return {
        data: {
          total_products: stats.totalProducts,
          categories: stats.categories.map((c) => ({
            category: c.category,
            products: c.count,
            min_price: c.minPrice,
            max_price: c.maxPrice,
            avg_price: c.avgPrice,
          })),
        },
        summary: `${stats.totalProducts} produtos em ${stats.totalCategories} categorias`,
      };
    },
  });

  return [searchProducts, getProductDetails, getCatalogOverview] as AgentTool[];
}
