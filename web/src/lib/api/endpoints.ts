import { request, toQueryString } from './client';
import type {
  CatalogStats,
  Conversation,
  DemoAccounts,
  Product,
  ProductInput,
  ProductPage,
  ProductQuery,
  SessionView,
  StoredMessage,
} from './types';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  companyName?: string;
  inviteCode?: string;
}

export const authApi = {
  login: (input: { email: string; password: string }) =>
    request<SessionView>('/auth/login', { method: 'POST', body: input }),
  register: (input: RegisterInput) => request<SessionView>('/auth/register', { method: 'POST', body: input }),
  me: () => request<SessionView>('/auth/me'),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
};

export const demoApi = {
  accounts: () => request<DemoAccounts>('/demo/accounts'),
};

export const productsApi = {
  list: (query: ProductQuery, signal?: AbortSignal) =>
    request<ProductPage>(`/products${toQueryString({ ...query })}`, { signal }),
  stats: () => request<CatalogStats>('/products/stats'),
  create: (input: ProductInput) => request<Product>('/products', { method: 'POST', body: input }),
  update: (id: string, input: ProductInput) => request<Product>(`/products/${id}`, { method: 'PUT', body: input }),
  remove: (id: string) => request<void>(`/products/${id}`, { method: 'DELETE' }),
};

export const uploadsApi = {
  image: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ url: string }>('/uploads/images', { method: 'POST', body: form });
  },
};

export const chatApi = {
  status: () => request<{ configured: boolean }>('/chat/status'),
  conversations: () => request<{ items: Conversation[] }>('/chat/conversations'),
  messages: (conversationId: string) =>
    request<{ items: StoredMessage[] }>(`/chat/conversations/${conversationId}/messages`),
};
