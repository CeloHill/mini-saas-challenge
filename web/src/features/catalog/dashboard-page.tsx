import { ChevronLeft, ChevronRight, Eye, PackageOpen, Plus, RotateCw, Search, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menu';
import type { Product, ProductSort } from '@/lib/api/types';
import { formatBRL, formatCount } from '@/lib/format';
import { useIsAdmin, useSession } from '@/stores/session';
import { CategoryStrip } from './category-strip';
import { ProductCard, ProductCardSkeleton } from './product-card';
import { DeleteProductDialog, ProductDetailsDialog } from './product-dialogs';
import { ProductFormDialog } from './product-form-dialog';
import { useCatalogStats, useProducts } from './use-catalog';

const PAGE_SIZE = 12;
const SORTS: Array<{ value: ProductSort; label: string }> = [
  { value: 'newest', label: 'Mais recentes' },
  { value: 'name_asc', label: 'Nome (A a Z)' },
  { value: 'price_asc', label: 'Menor preço' },
  { value: 'price_desc', label: 'Maior preço' },
];

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function useCatalogFilters() {
  const [params, setParams] = useSearchParams();
  const sortParam = params.get('ordem');
  const filters = {
    search: params.get('busca') ?? '',
    category: params.get('categoria'),
    sort: (SORTS.some((s) => s.value === sortParam) ? sortParam : 'newest') as ProductSort,
    page: Math.max(1, Number(params.get('pagina')) || 1),
  };
  const update = useCallback(
    (changes: Partial<Record<'busca' | 'categoria' | 'ordem' | 'pagina', string | null>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          if (!('pagina' in changes)) next.delete('pagina');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { filters, update };
}

export function DashboardPage() {
  const isAdmin = useIsAdmin();
  const company = useSession((s) => s.company);
  const { filters, update } = useCatalogFilters();
  const [searchInput, setSearchInput] = useState(filters.search);
  const debouncedSearch = useDebounced(searchInput.trim());

  // The URL can change without typing (the nav link clears it), so the field follows it. The trim
  // comparison keeps the trailing space of someone still typing.
  const [urlSearch, setUrlSearch] = useState(filters.search);
  if (filters.search !== urlSearch) {
    setUrlSearch(filters.search);
    if (filters.search !== searchInput.trim()) setSearchInput(filters.search);
  }

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  // Runs when the debounced text changes and reads the current URL without reacting to it, so a URL
  // cleared elsewhere (the nav link) is not overwritten by text typed before.
  const applySearch = useEffectEvent((search: string) => {
    if (search !== filters.search) update({ busca: search });
  });
  useEffect(() => applySearch(debouncedSearch), [debouncedSearch]);

  const stats = useCatalogStats();
  const products = useProducts({
    page: filters.page,
    pageSize: PAGE_SIZE,
    search: filters.search || undefined,
    category: filters.category ?? undefined,
    sort: filters.sort,
  });

  const totalPages = products.data?.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && totalPages > 0 && filters.page > totalPages) update({ pagina: String(totalPages) });
  }, [totalPages, filters.page, update]);

  const categories = useMemo(() => stats.data?.categories.map((c) => c.category) ?? [], [stats.data]);
  const hasFilters = Boolean(filters.search || filters.category);
  const page = products.data;
  const catalogEmpty = stats.data?.totalProducts === 0;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (product: Product) => {
    setViewing(null);
    setEditing(product);
    setFormOpen(true);
  };
  const openDelete = (product: Product) => {
    setViewing(null);
    setDeleting(product);
  };
  const clearFilters = () => {
    setSearchInput('');
    update({ busca: null, categoria: null });
  };

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1.5">
          <h1 className="text-3xl font-semibold tracking-tight">Catálogo</h1>
          <p className="max-w-[60ch] text-muted-foreground">
            {stats.data && stats.data.totalProducts > 0 && stats.data.minPrice !== null && stats.data.maxPrice !== null
              ? `${formatCount(stats.data.totalProducts, 'produto', 'produtos')} em ${formatCount(stats.data.totalCategories, 'categoria', 'categorias')}, ${
                  stats.data.minPrice === stats.data.maxPrice
                    ? `por ${formatBRL(stats.data.minPrice)}`
                    : `de ${formatBRL(stats.data.minPrice)} a ${formatBRL(stats.data.maxPrice)}`
                }.`
              : `Produtos da ${company?.name ?? 'sua empresa'}.`}
          </p>
        </div>
        {isAdmin ? (
          <Button onClick={openCreate}>
            <Plus /> Novo produto
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" aria-hidden /> Somente leitura: só administradores editam o catálogo.
          </p>
        )}
      </header>

      <CategoryStrip
        stats={stats.data}
        loading={stats.isLoading}
        selected={filters.category}
        onSelect={(category) => update({ categoria: category })}
      />

      {!catalogEmpty ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Buscar produtos"
              aria-label="Buscar produtos"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-3">
            <Select
              value={filters.sort}
              onValueChange={(value) => update({ ordem: value === 'newest' ? null : value })}
            >
              <SelectTrigger className="sm:w-44" aria-label="Ordenar por">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {SORTS.map((sort) => (
                  <SelectItem key={sort.value} value={sort.value}>
                    {sort.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      <section aria-label="Produtos" aria-busy={products.isFetching} className="grid gap-8">
        {products.isError ? (
          <div className="grid justify-items-start gap-3 rounded-lg border bg-card p-6">
            <p className="font-medium">Não foi possível carregar o catálogo.</p>
            <p className="text-sm text-muted-foreground">{products.error.message}</p>
            <Button variant="outline" onClick={() => void products.refetch()}>
              <RotateCw /> Tentar de novo
            </Button>
          </div>
        ) : catalogEmpty ? (
          <div className="grid justify-items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
            <PackageOpen className="size-8 text-muted-foreground" aria-hidden />
            <p className="text-lg font-medium">O catálogo está vazio</p>
            <p className="max-w-[46ch] text-sm text-muted-foreground">
              {isAdmin
                ? 'Cadastre o primeiro produto. A partir daí o assistente já consegue responder sobre ele.'
                : 'Quando o administrador cadastrar produtos, eles aparecem aqui e o assistente passa a responder sobre eles.'}
            </p>
            {isAdmin ? (
              <Button onClick={openCreate} className="mt-2">
                <Plus /> Novo produto
              </Button>
            ) : null}
          </div>
        ) : page && page.items.length === 0 ? (
          <div className="grid justify-items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center">
            <Search className="size-7 text-muted-foreground" aria-hidden />
            <p className="font-medium">Nenhum produto com esses filtros</p>
            <p className="text-sm text-muted-foreground">Tente outra busca ou veja todas as categorias.</p>
            {hasFilters ? (
              <Button variant="outline" onClick={clearFilters} className="mt-1">
                <X /> Limpar filtros
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {page
                ? page.items.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      canManage={isAdmin}
                      onOpen={setViewing}
                      onEdit={openEdit}
                      onDelete={openDelete}
                    />
                  ))
                : Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
            </div>

            {page && page.totalPages > 1 ? (
              <nav aria-label="Paginação" className="flex items-center justify-between gap-4 border-t pt-6">
                <p className="text-sm text-muted-foreground">
                  Página {page.page} de {page.totalPages}, {page.total} produtos
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page.page <= 1 || products.isFetching}
                    onClick={() => update({ pagina: String(page.page - 1) })}
                  >
                    <ChevronLeft /> Anterior
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page.page >= page.totalPages || products.isFetching}
                    onClick={() => update({ pagina: String(page.page + 1) })}
                  >
                    Próxima <ChevronRight />
                  </Button>
                </div>
              </nav>
            ) : null}
          </>
        )}
      </section>

      <ProductDetailsDialog
        product={viewing}
        canManage={isAdmin}
        onOpenChange={(open) => !open && setViewing(null)}
        onEdit={openEdit}
        onDelete={openDelete}
      />
      {isAdmin ? (
        <>
          <ProductFormDialog open={formOpen} product={editing} categories={categories} onOpenChange={setFormOpen} />
          <DeleteProductDialog product={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
        </>
      ) : null}
    </div>
  );
}
