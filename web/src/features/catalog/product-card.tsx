import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { PriceTag } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/skeleton';
import type { Product } from '@/lib/api/types';
import { ProductImage } from './product-image';

interface ProductCardProps {
  product: Product;
  canManage: boolean;
  onOpen(product: Product): void;
  onEdit(product: Product): void;
  onDelete(product: Product): void;
}

export function ProductCard({ product, canManage, onOpen, onEdit, onDelete }: ProductCardProps) {
  return (
    <article className="group relative grid content-start gap-3">
      <div className="relative">
        <ProductImage src={product.imageUrl} alt="" className="aspect-[4/3] rounded-lg" />
        <PriceTag value={product.price} className="absolute bottom-3 left-3 text-[0.95rem] shadow-sm" />
        {canManage ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="icon-sm"
                className="absolute right-2.5 top-2.5 z-10 rounded-full bg-card/90 shadow-sm backdrop-blur hover:bg-card"
                aria-label={`Ações para ${product.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEdit(product)}>
                <Pencil /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem destructive onSelect={() => onDelete(product)}>
                <Trash2 /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground">{product.category}</p>
        <h3 className="font-semibold leading-snug">
          <button
            type="button"
            onClick={() => onOpen(product)}
            className="text-left underline decoration-transparent underline-offset-4 transition-colors after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-ring group-hover:decoration-muted-foreground/40"
          >
            {product.name}
          </button>
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{product.description}</p>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="grid content-start gap-3">
      <Skeleton className="aspect-[4/3] rounded-lg" />
      <div className="grid gap-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  );
}
