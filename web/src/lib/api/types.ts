
export type Role = 'admin' | 'user';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
}

export interface Company {
  id: string;
  name: string;
  inviteCode?: string;
}

export interface SessionView {
  user: User;
  company: Company;
}

export interface DemoAccounts {
  password: string;
  companies: Array<{ name: string; accounts: Array<{ name: string; email: string; role: Role }> }>;
}

export interface Product {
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

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'name_asc';

export interface ProductQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  category?: string;
  sort?: ProductSort;
}

export interface ProductInput {
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
}

export interface CategorySummary {
  category: string;
  count: number;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
}

export interface CatalogStats {
  totalProducts: number;
  totalCategories: number;
  minPrice: number | null;
  maxPrice: number | null;
  categories: CategorySummary[];
}

export interface ErrorDetail {
  field: string;
  message: string;
}
