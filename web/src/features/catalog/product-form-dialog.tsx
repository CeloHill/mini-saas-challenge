import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, Link2, Loader2, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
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
import { uploadsApi } from '@/lib/api/endpoints';
import type { Product, ProductInput } from '@/lib/api/types';
import { parseBRLInput, toBRLInput } from '@/lib/format';
import { applyServerErrors } from '@/lib/form-errors';
import { cn } from '@/lib/utils';
import { ProductImage } from './product-image';
import { useProductMutations } from './use-catalog';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const isImageUrl = (value: string) => {
  if (value === '' || /^\/uploads\//.test(value)) return true;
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
  imageUrl: z.string().trim().max(500).refine(isImageUrl, 'Use um link http(s) ou envie um arquivo.'),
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
  const [imageMode, setImageMode] = useState<'link' | 'upload'>(
    product?.imageUrl?.startsWith('/uploads/') ? 'upload' : 'link',
  );
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseFile = useRef<HTMLButtonElement>(null);
  const categoryListId = useId();

  const form = useForm<ProductForm>({ resolver: zodResolver(schema), defaultValues: toForm(product) });
  const { errors } = form.formState;
  const imageUrl = useWatch({ control: form.control, name: 'imageUrl' });

  const removeImage = () => {
    form.setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
    // The remove button disappears with the image, so focus moves to the active image control.
    if (imageMode === 'link') form.setFocus('imageUrl');
    else chooseFile.current?.focus();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) return toast.error('Use uma imagem PNG, JPEG ou WebP.');
    if (file.size > MAX_UPLOAD_BYTES) return toast.error('A imagem pode ter no máximo 2 MB.');
    setUploading(true);
    try {
      const { url } = await uploadsApi.image(file);
      form.setValue('imageUrl', url, { shouldDirty: true, shouldValidate: true });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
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
              {uploading ? (
                <div className="absolute inset-0 grid place-items-center rounded-lg bg-background/70">
                  <Loader2 className="size-5 animate-spin text-primary" aria-label="Enviando imagem" />
                </div>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="Origem da imagem"
              className="grid grid-cols-2 rounded-md bg-muted p-0.5 text-xs"
            >
              {(['link', 'upload'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={imageMode === mode}
                  onClick={() => setImageMode(mode)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-[5px] py-1.5 font-medium text-muted-foreground transition-colors',
                    imageMode === mode && 'bg-card text-foreground shadow-sm',
                  )}
                >
                  {mode === 'link' ? <Link2 className="size-3.5" /> : <Upload className="size-3.5" />}
                  {mode === 'link' ? 'Link' : 'Arquivo'}
                </button>
              ))}
            </div>

            {imageMode === 'link' ? (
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
            ) : (
              <div className="grid gap-1.5">
                <input
                  ref={fileInput}
                  type="file"
                  accept={ACCEPTED_TYPES.join(',')}
                  hidden
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />
                <Button
                  ref={chooseFile}
                  variant="outline"
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading}
                >
                  <ImagePlus /> Escolher arquivo
                </Button>
                <p className="text-xs text-muted-foreground">PNG, JPEG ou WebP, até 2 MB.</p>
                {errors.imageUrl?.message ? (
                  <p className="text-sm text-destructive">{errors.imageUrl.message}</p>
                ) : null}
              </div>
            )}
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
        <Button type="submit" form="product-form" disabled={saving || uploading}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          {product ? 'Salvar alterações' : 'Criar produto'}
        </Button>
        <RequiredNote className="self-center sm:order-first sm:mr-auto" />
      </DialogFooter>
    </>
  );
}
