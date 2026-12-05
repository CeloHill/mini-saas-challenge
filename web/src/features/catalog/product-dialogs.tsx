import { Loader2, Pencil, Trash2 } from 'lucide-react';
import type { MouseEvent } from 'react';
import { toast } from 'sonner';
import { PriceTag } from '@/components/brand';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/api/client';
import type { Product } from '@/lib/api/types';
import { ProductImage } from './product-image';
import { useProductMutations } from './use-catalog';

interface DetailsProps {
  product: Product | null;
  canManage: boolean;
  onOpenChange(open: boolean): void;
  onEdit(product: Product): void;
  onDelete(product: Product): void;
}

export function ProductDetailsDialog({ product, canManage, onOpenChange, onEdit, onDelete }: DetailsProps) {
  return (
    <Dialog open={product !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0 sm:grid-cols-2">
        {product ? (
          <>
            <ProductImage
              src={product.imageUrl}
              alt={product.name}
              className="aspect-[4/3] sm:aspect-auto sm:min-h-full"
            />
            <div className="grid content-start gap-4 p-6">
              <div className="grid gap-1.5 pr-8">
                <p className="text-sm text-muted-foreground">{product.category}</p>
                <DialogTitle>{product.name}</DialogTitle>
              </div>
              <PriceTag value={product.price} className="justify-self-start text-lg" />
              <DialogDescription className="whitespace-pre-line text-base leading-relaxed text-foreground">
                {product.description}
              </DialogDescription>
              {canManage ? (
                <div className="mt-2 flex gap-2 border-t pt-4">
                  <Button variant="outline" onClick={() => onEdit(product)}>
                    <Pencil /> Editar
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete(product)}
                  >
                    <Trash2 /> Excluir
                  </Button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function DeleteProductDialog({
  product,
  onOpenChange,
}: {
  product: Product | null;
  onOpenChange(open: boolean): void;
}) {
  const { remove } = useProductMutations();

  const confirm = (event: MouseEvent) => {
    event.preventDefault();
    if (!product) return;
    remove.mutate(product.id, {
      onSuccess: () => {
        toast.success('Produto excluído');
        onOpenChange(false);
      },
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : 'Não foi possível excluir o produto.'),
    });
  };

  return (
    <AlertDialog open={product !== null} onOpenChange={(open) => !remove.isPending && onOpenChange(open)}>
      <AlertDialogContent>
        <div className="grid gap-2">
          <AlertDialogTitle>Excluir “{product?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            O produto sai do catálogo e o assistente deixa de oferecê-lo. Não dá para desfazer.
          </AlertDialogDescription>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={remove.isPending}>
              Cancelar
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button variant="destructive" onClick={confirm} disabled={remove.isPending}>
              {remove.isPending ? <Loader2 className="animate-spin" /> : null}
              Excluir produto
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
