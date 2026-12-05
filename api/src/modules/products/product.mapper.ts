import type { CategorySummary, ProductRecord } from './product.repository.js';

export interface ProductDto {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: 'BRL';
  category: string;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export const centsToAmount = (cents: number): number => Math.round(cents) / 100;
export const amountToCents = (amount: number): number => Math.round(amount * 100);

export function toProductDto(record: ProductRecord): ProductDto {
  return {
    id: record._id.toHexString(),
    name: record.name,
    description: record.description,
    price: centsToAmount(record.priceCents),
    currency: 'BRL',
    category: record.category,
    imageUrl: record.imageUrl ?? null,
    createdAt: new Date(record.createdAt).toISOString(),
    updatedAt: new Date(record.updatedAt).toISOString(),
  };
}

export interface CategorySummaryDto {
  category: string;
  count: number;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
}

export function toCategorySummaryDto(summary: CategorySummary): CategorySummaryDto {
  return {
    category: summary.category,
    count: summary.count,
    minPrice: centsToAmount(summary.minPriceCents),
    maxPrice: centsToAmount(summary.maxPriceCents),
    avgPrice: centsToAmount(summary.avgPriceCents),
  };
}
