import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productsApi } from '@/lib/api/endpoints';
import type { ProductInput, ProductQuery } from '@/lib/api/types';

export const catalogKeys = {
  all: ['products'] as const,
  list: (query: ProductQuery) => ['products', 'list', query] as const,
  stats: ['products', 'stats'] as const,
};

export function useProducts(query: ProductQuery) {
  return useQuery({
    queryKey: catalogKeys.list(query),
    queryFn: ({ signal }) => productsApi.list(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCatalogStats() {
  return useQuery({ queryKey: catalogKeys.stats, queryFn: productsApi.stats });
}

export function useProductMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: catalogKeys.all });
  return {
    create: useMutation({ mutationFn: (input: ProductInput) => productsApi.create(input), onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: ProductInput }) => productsApi.update(id, input),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: (id: string) => productsApi.remove(id), onSuccess: invalidate }),
  };
}
