import { z } from 'zod';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name_asc'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

const UPLOAD_PATH = /^\/uploads\/[a-f0-9]{24}\/[a-f0-9-]{36}\.(png|jpg|jpeg|webp)$/i;

export function isUploadPath(value: string): boolean {
  return UPLOAD_PATH.test(value);
}

// The upload path behind an image, whether stored as /uploads/... or as an absolute URL to the same file.
export function uploadPathOf(value: string): string | null {
  if (isUploadPath(value)) return value;
  try {
    const { pathname } = new URL(value);
    return isUploadPath(pathname) ? pathname : null;
  } catch {
    return null;
  }
}

// An image is an external http(s) link or a file uploaded through POST /uploads/images.
function isAllowedImageUrl(value: string): boolean {
  if (isUploadPath(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

const hasAtMostTwoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const imageUrlValue = z
  .union([
    z.null(),
    z.literal(''),
    z
      .string()
      .trim()
      .max(500, 'URL de imagem muito longa.')
      .refine(isAllowedImageUrl, 'URL de imagem inválida (use http/https).'),
  ])
  .transform((value) => value || null);

const fields = {
  name: z.string().trim().min(2, 'O nome precisa ter ao menos 2 caracteres.').max(120, 'Nome muito longo.'),
  description: z.string().trim().min(1, 'Informe a descrição.').max(2000, 'Descrição muito longa.'),
  price: z
    .number({ error: 'Informe o preço como número.' })
    .min(0, 'O preço não pode ser negativo.')
    .max(1_000_000, 'Preço acima do limite.')
    .refine(hasAtMostTwoDecimals, 'Use no máximo duas casas decimais.'),
  category: z.string().trim().min(2, 'Informe a categoria.').max(60, 'Categoria muito longa.'),
};

// Unknown fields such as companyId are stripped.
export const productInputSchema = z.object({
  ...fields,
  imageUrl: imageUrlValue.optional().transform((value) => value ?? null),
});

export const productPatchSchema = z
  .object({
    name: fields.name.optional(),
    description: fields.description.optional(),
    price: fields.price.optional(),
    category: fields.category.optional(),
    imageUrl: imageUrlValue.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), 'Informe ao menos um campo para atualizar.');

export const productListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
    search: z.string().trim().max(100).optional(),
    category: z.string().trim().max(60).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(PRODUCT_SORTS).default('newest'),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'minPrice não pode ser maior que maxPrice.',
    path: ['minPrice'],
  });

export type ProductInput = z.output<typeof productInputSchema>;
export type ProductPatch = z.output<typeof productPatchSchema>;
export type ProductListQuery = z.output<typeof productListQuerySchema>;
