import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Field, FieldGroup, Input, RequiredNote, Textarea } from '@/components/ui/input';
import { ApiError } from '@/lib/api/client';
import type { Product, ProductInput } from '@/lib/api/types';
import { parseBRLInput, toBRLInput } from '@/lib/format';
import { applyServerErrors } from '@/lib/form-errors';
import { ProductImage } from './product-image';
import { useProductMutations } from './use-catalog';

const isImageUrl = (value: string) => {
  if (value === '') return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const schema = z.object({
  name: z.string().trim().min(2, 'O nome precisa ter ao menos 2 caracteres.').max(120, 'Nome muito longo.'),
  category: z.string().trim().min(2, 'Informe a categoria.').max(60, 'Categoria muito longa.'),
  price: z.string().superRefine((raw, ctx) => {
    const value = parseBRLInput(raw);
    if (value === null) return ctx.addIssue({ code: 'custom', message: 'Informe o preço, por exemplo 1.299,90.' });
    if (value > 1_000_000) return ctx.addIssue({ code: 'custom', message: 'Preço acima do limite (R$ 1.000.000).' });
    if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6)
      ctx.addIssue({ code: 'custom', message: 'Use no máximo duas casas decimais.' });
  }),
  description: z.string().trim().min(1, 'Informe a descrição.').max(2000, 'Descrição muito longa.'),
  imageUrl: z.string().trim().max(500).refine(isImageUrl, 'Use um link http(s).'),
});
type ProductForm = z.infer<typeof schema>;

const EMPTY: ProductForm = { name: '', category: '', price: '', description: '', imageUrl: '' };

function toForm(product: Product | null): ProductForm {
  if (!product) return EMPTY;
  return {
    name: product.name,
    category: product.category,
    price: toBRLInput(product.price),
    description: product.description,
    imageUrl: product.imageUrl ?? '',
  };
}

interface ProductFormDialogProps {
  open: boolean;
  product: Product | null;
  categories: string[];
  onOpenChange(open: boolean): void;
}

export function ProductFormDialog({ open, product, categories, onOpenChange }: ProductFormDialogProps) {
  const mutations = useProductMutations();
  const saving = mutations.create.isPending || mutations.update.isPending;
  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <ProductForm
          key={product?.id ?? 'new'}
          product={product}
          categories={categories}
          mutations={mutations}
          saving={saving}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface ProductFormProps {
  product: Product | null;
  categories: string[];
  mutations: ReturnType<typeof useProductMutations>;
  saving: boolean;
  onDone(): void;
}

function ProductForm({ product, categories, mutations, saving, onDone }: ProductFormProps) {
  const { create, update } = mutations;
  const [formError, setFormError] = useState<string | null>(null);
  const categoryListId = useId();

  const form = useForm<ProductForm>({ resolver: zodResolver(schema), defaultValues: toForm(product) });
  const { errors } = form.formState;
  const imageUrl = useWatch({ control: form.control, name: 'imageUrl' });

  const removeImage = () => {
    form.setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
    // The remove button disappears with the image, so focus moves back to the link field.
    form.setFocus('imageUrl');
  };

  const submit = (values: ProductForm) => {
    setFormError(null);
    const input: ProductInput = {
      name: values.name,
      category: values.category,
      price: parseBRLInput(values.price) ?? 0,
      description: values.description,
      imageUrl: values.imageUrl || null,
    };
    const options = {
      onSuccess: () => {
        toast.success(product ? 'Alterações salvas' : 'Produto criado');
        onDone();
      },
      onError: (error: Error) => {
        if (error instanceof ApiError && error.code === 'PRODUCT_NAME_TAKEN') {
          form.setError('name', { type: 'server', message: error.message });
          return;
        }
        setFormError(applyServerErrors(error, form.setError, ['name', 'category', 'price', 'description', 'imageUrl']));
      },
    };
    if (product) update.mutate({ id: product.id, input }, options);
    else create.mutate(input, options);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{product ? 'Editar produto' : 'Novo produto'}</DialogTitle>
        <DialogDescription>O assistente passa a usar estas informações assim que você salvar.</DialogDescription>
      </DialogHeader>

      <form
        id="product-form"
        onSubmit={form.handleSubmit(submit)}
        noValidate
        className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_13rem]"
      >
        <div className="grid content-start gap-4">
          <Field id="product-name" label="Nome" required error={errors.name?.message}>
            {(control) => <Input {...control} {...form.register('name')} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
            <Field id="product-category" label="Categoria" required error={errors.category?.message}>
              {(control) => (
                <>
                  <Input list={categoryListId} {...control} {...form.register('category')} />
                  <datalist id={categoryListId}>
                    {categories.map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            <Field id="product-price" label="Preço" required error={errors.price?.message}>
              {(control) => (
                <Controller
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <CurrencyInput
                      {...control}
                      ref={field.ref}
                      name={field.name}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              )}
            </Field>
          </div>
          <Field id="product-description" label="Descrição" required error={errors.description?.message}>
            {(control) => <Textarea rows={5} {...control} {...form.register('description')} />}
          </Field>
        </div>

        <FieldGroup label="Imagem">
          <div className="grid gap-3">
            <div className="relative">
              <ProductImage src={imageUrl || null} alt="Prévia da imagem" className="aspect-4/3 rounded-lg border" />
              {imageUrl ? (
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="absolute right-2 top-2 rounded-full bg-card/90 shadow-sm"
                  onClick={removeImage}
                  aria-label="Remover imagem"
                >
                  <X />
                </Button>
              ) : null}
            </div>

            <Field
              id="product-image"
              label="Link da imagem"
              error={errors.imageUrl?.message}
              className="[&>label]:sr-only"
            >
              {(control) => (
                <Input placeholder="https://" inputMode="url" {...control} {...form.register('imageUrl')} />
              )}
            </Field>
          </div>
        </FieldGroup>
      </form>

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" form="product-form" disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          {product ? 'Salvar alterações' : 'Criar produto'}
        </Button>
        <RequiredNote className="self-center sm:order-first sm:mr-auto" />
      </DialogFooter>
    </>
  );
}
