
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

export interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
}

export interface StoredToolCall {
  name: string;
  input: unknown;
  ok: boolean;
  summary: string;
}

export interface StoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: 'complete' | 'aborted' | 'error';
  toolCalls: StoredToolCall[];
  createdAt: string;
}

// Events of POST /chat with Accept: text/event-stream.
export type ChatStreamEvent =
  | { type: 'conversation'; conversationId: string; title: string }
  | { type: 'status'; status: 'thinking' | 'calling_tools' }
  | { type: 'text_delta'; text: string }
  | { type: 'tool_start'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; name: string; ok: boolean; summary: string }
  | { type: 'done'; reply: string; stopReason: string }
  | { type: 'error'; code: string; message: string };

export interface ErrorDetail {
  field: string;
  message: string;
}
