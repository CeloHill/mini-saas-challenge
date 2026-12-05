import { ScrollRow } from '@/components/ui/scroll-row';
import { Skeleton } from '@/components/ui/skeleton';
import type { CatalogStats } from '@/lib/api/types';
import { formatBRLShort } from '@/lib/format';
import { cn } from '@/lib/utils';

const ALL = '__all';

interface CategoryStripProps {
  stats: CatalogStats | undefined;
  loading: boolean;
  selected: string | null;
  onSelect(category: string | null): void;
}

function priceRange(min: number, max: number): string {
  return min === max ? formatBRLShort(min) : `${formatBRLShort(min)} a ${formatBRLShort(max)}`;
}

export function CategoryStrip({ stats, loading, selected, onSelect }: CategoryStripProps) {
  if (loading && !stats) {
    return (
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[3.75rem] w-40 shrink-0 rounded-lg" />
        ))}
      </div>
    );
  }
  if (!stats || stats.totalProducts === 0) return null;

  const options = [
    {
      key: null,
      label: 'Todas',
      count: stats.totalProducts,
      range: stats.minPrice !== null && stats.maxPrice !== null ? priceRange(stats.minPrice, stats.maxPrice) : '',
    },
    ...stats.categories.map((c) => ({
      key: c.category,
      label: c.category,
      count: c.count,
      range: priceRange(c.minPrice, c.maxPrice),
    })),
  ];

  return (
    <ScrollRow
      role="group"
      aria-label="Filtrar por categoria"
      activeKey={selected ?? ALL}
      className="-mx-4 -my-1 sm:-mx-6 lg:-mx-1"
      contentClassName="px-4 py-1 sm:px-6 lg:px-1"
    >
      {options.map((option) => {
        const active = selected === option.key;
        return (
          <button
            key={option.key ?? ALL}
            type="button"
            aria-pressed={active}
            data-active={active || undefined}
            onClick={() => onSelect(option.key)}
            className={cn(
              'grid min-w-36 gap-0.5 rounded-lg border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-primary/40',
              active && 'border-primary bg-accent/60',
            )}
          >
            <span className="flex items-baseline justify-between gap-3 text-sm font-medium">
              {option.label}
              <span className={cn('text-xs text-muted-foreground', active && 'text-accent-foreground')}>
                {option.count}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">{option.range}</span>
          </button>
        );
      })}
    </ScrollRow>
  );
}
