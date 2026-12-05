import type { AuthContext } from '../../shared/auth/auth-context.js';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors/app-error.js';
import { isDuplicateKeyError } from '../../shared/errors/mongo-errors.js';
import {
  amountToCents,
  toCategorySummaryDto,
  toProductDto,
  type CategorySummaryDto,
  type ProductDto,
} from './product.mapper.js';
import type { ProductRepository } from './product.repository.js';
import {
  uploadPathOf,
  type ProductInput,
  type ProductListQuery,
  type ProductPatch,
  type ProductSort,
} from './product.schemas.js';

export interface ProductPage {
  items: ProductDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CatalogStats {
  totalProducts: number;
  totalCategories: number;
  minPrice: number | null;
  maxPrice: number | null;
  categories: CategorySummaryDto[];
}

export interface ProductSearchParams {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: ProductSort;
  limit: number;
}

const NOT_FOUND = 'Produto não encontrado.';

export class ProductService {
  constructor(private readonly products: ProductRepository) {}

  async list(auth: AuthContext, query: ProductListQuery): Promise<ProductPage> {
    const { items, total } = await this.products.search(auth.companyId, {
      search: query.search,
      category: query.category,
      minPriceCents: query.minPrice === undefined ? undefined : amountToCents(query.minPrice),
      maxPriceCents: query.maxPrice === undefined ? undefined : amountToCents(query.maxPrice),
      sort: query.sort,
      skip: (query.page - 1) * query.pageSize,
      limit: query.pageSize,
    });
    return {
      items: items.map(toProductDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  // Used by the agent tools: same query as the HTTP route, without pagination.
  async search(companyId: string, params: ProductSearchParams): Promise<{ items: ProductDto[]; total: number }> {
    const { items, total } = await this.products.search(companyId, {
      search: params.search,
      category: params.category,
      minPriceCents: params.minPrice === undefined ? undefined : amountToCents(params.minPrice),
      maxPriceCents: params.maxPrice === undefined ? undefined : amountToCents(params.maxPrice),
      sort: params.sort,
      skip: 0,
      limit: params.limit,
    });
    return { items: items.map(toProductDto), total };
  }

  // Another company's product answers 404, not 403, so its existence is not revealed.
  async get(companyId: string, id: string): Promise<ProductDto> {
    const record = await this.products.findById(companyId, id);
    if (!record) throw new NotFoundError(NOT_FOUND);
    return toProductDto(record);
  }

  async create(auth: AuthContext, input: ProductInput): Promise<ProductDto> {
    this.assertImageOwnership(auth, input.imageUrl);
    try {
      const record = await this.products.create(auth.companyId, {
        name: input.name,
        description: input.description,
        priceCents: amountToCents(input.price),
        category: input.category,
        imageUrl: input.imageUrl,
      });
      return toProductDto(record);
    } catch (error) {
      throw this.translate(error);
    }
  }

  async update(auth: AuthContext, id: string, changes: ProductInput | ProductPatch): Promise<ProductDto> {
    if (changes.imageUrl !== undefined) this.assertImageOwnership(auth, changes.imageUrl);
    const doc = await this.products.findDocument(auth.companyId, id);
    if (!doc) throw new NotFoundError(NOT_FOUND);

    if (changes.name !== undefined) doc.name = changes.name;
    if (changes.description !== undefined) doc.description = changes.description;
    if (changes.price !== undefined) doc.priceCents = amountToCents(changes.price);
    if (changes.category !== undefined) doc.category = changes.category;
    if (changes.imageUrl !== undefined) doc.imageUrl = changes.imageUrl;

    try {
      return toProductDto(await this.products.save(doc));
    } catch (error) {
      throw this.translate(error);
    }
  }

  async remove(auth: AuthContext, id: string): Promise<void> {
    const deleted = await this.products.delete(auth.companyId, id);
    if (!deleted) throw new NotFoundError(NOT_FOUND);
  }

  async stats(companyId: string): Promise<CatalogStats> {
    const categories = (await this.products.categorySummary(companyId)).map(toCategorySummaryDto);
    return {
      totalProducts: categories.reduce((sum, c) => sum + c.count, 0),
      totalCategories: categories.length,
      minPrice: categories.length ? Math.min(...categories.map((c) => c.minPrice)) : null,
      maxPrice: categories.length ? Math.max(...categories.map((c) => c.maxPrice)) : null,
      categories,
    };
  }

  // An uploaded image is valid only inside the caller's own company folder.
  private assertImageOwnership(auth: AuthContext, imageUrl: string | null | undefined): void {
    const path = imageUrl ? uploadPathOf(imageUrl) : null;
    if (path && !path.startsWith(`/uploads/${auth.companyId}/`)) {
      throw new ValidationError('Dados inválidos.', [
        { field: 'imageUrl', message: 'Imagem não pertence à sua empresa.' },
      ]);
    }
  }

  private translate(error: unknown): unknown {
    if (isDuplicateKeyError(error, 'nameKey')) {
      return new ConflictError('PRODUCT_NAME_TAKEN', 'Já existe um produto com esse nome.');
    }
    return error;
  }
}
