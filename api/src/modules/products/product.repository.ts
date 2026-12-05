import { Types, type QueryFilter, type SortOrder } from 'mongoose';
import { escapeRegex, normalizeText, searchTokens } from '../../shared/text.js';
import { isObjectIdString } from '../../shared/validation.js';
import { ProductModel, type Product, type ProductDocument } from './product.model.js';
import type { ProductSort } from './product.schemas.js';

export interface ProductSearchCriteria {
  search?: string;
  category?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  sort: ProductSort;
  skip: number;
  limit: number;
}

export interface CategorySummary {
  category: string;
  count: number;
  minPriceCents: number;
  maxPriceCents: number;
  avgPriceCents: number;
}

export type ProductRecord = Pick<Product, 'name' | 'description' | 'priceCents' | 'category' | 'imageUrl'> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

const SORTS: Record<ProductSort, Record<string, SortOrder>> = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { priceCents: 1, _id: 1 },
  price_desc: { priceCents: -1, _id: 1 },
  name_asc: { nameKey: 1, _id: 1 },
};

const PUBLIC_FIELDS = 'name description priceCents category imageUrl createdAt updatedAt';

// companyId is always explicit here; the tenant plugin double-checks it.
export class ProductRepository {
  async search(companyId: string, criteria: ProductSearchCriteria): Promise<{ items: ProductRecord[]; total: number }> {
    const filter: QueryFilter<Product> = { companyId: new Types.ObjectId(companyId) };

    const tokens = criteria.search ? searchTokens(criteria.search) : [];
    if (tokens.length > 0) filter.$and = tokens.map((token) => ({ searchText: { $regex: escapeRegex(token) } }));
    if (criteria.category) filter.categoryKey = normalizeText(criteria.category);
    if (criteria.minPriceCents !== undefined || criteria.maxPriceCents !== undefined) {
      filter.priceCents = {
        ...(criteria.minPriceCents !== undefined ? { $gte: criteria.minPriceCents } : {}),
        ...(criteria.maxPriceCents !== undefined ? { $lte: criteria.maxPriceCents } : {}),
      };
    }

    const [items, total] = await Promise.all([
      ProductModel.find(filter)
        .select(PUBLIC_FIELDS)
        .sort(SORTS[criteria.sort])
        .skip(criteria.skip)
        .limit(criteria.limit)
        .lean<ProductRecord[]>(),
      ProductModel.countDocuments(filter),
    ]);
    return { items, total };
  }

  async findById(companyId: string, id: string): Promise<ProductRecord | null> {
    if (!isObjectIdString(id)) return null;
    return ProductModel.findOne({ _id: id, companyId: new Types.ObjectId(companyId) })
      .select(PUBLIC_FIELDS)
      .lean<ProductRecord>();
  }

  async findDocument(companyId: string, id: string): Promise<ProductDocument | null> {
    if (!isObjectIdString(id)) return null;
    return ProductModel.findOne({ _id: id, companyId: new Types.ObjectId(companyId) });
  }

  async create(
    companyId: string,
    data: Pick<Product, 'name' | 'description' | 'priceCents' | 'category' | 'imageUrl'>,
  ): Promise<ProductRecord> {
    const doc = await ProductModel.create({ ...data, companyId: new Types.ObjectId(companyId) });
    return this.toRecord(doc);
  }

  async save(doc: ProductDocument): Promise<ProductRecord> {
    await doc.save();
    return this.toRecord(doc);
  }

  async delete(companyId: string, id: string): Promise<boolean> {
    if (!isObjectIdString(id)) return false;
    const result = await ProductModel.deleteOne({ _id: id, companyId: new Types.ObjectId(companyId) });
    return result.deletedCount === 1;
  }

  async categorySummary(companyId: string): Promise<CategorySummary[]> {
    return ProductModel.aggregate<CategorySummary>([
      { $match: { companyId: new Types.ObjectId(companyId) } },
      {
        $group: {
          _id: '$categoryKey',
          category: { $first: '$category' },
          count: { $sum: 1 },
          minPriceCents: { $min: '$priceCents' },
          maxPriceCents: { $max: '$priceCents' },
          avgPriceCents: { $avg: '$priceCents' },
        },
      },
      { $sort: { count: -1, category: 1 } },
      {
        $project: {
          _id: 0,
          category: 1,
          count: 1,
          minPriceCents: 1,
          maxPriceCents: 1,
          avgPriceCents: { $round: ['$avgPriceCents', 0] },
        },
      },
    ]);
  }

  private toRecord(doc: ProductDocument): ProductRecord {
    const plain = doc.toObject();
    return {
      _id: plain._id,
      name: plain.name,
      description: plain.description,
      priceCents: plain.priceCents,
      category: plain.category,
      imageUrl: plain.imageUrl ?? null,
      createdAt: plain.createdAt,
      updatedAt: plain.updatedAt,
    };
  }
}
