import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { tenantField, tenantPlugin } from '../../shared/tenancy/tenant.plugin.js';
import { normalizeText } from '../../shared/text.js';

const productSchema = new Schema(
  {
    ...tenantField,
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    // Integer cents avoid floating-point errors with money.
    priceCents: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: 'priceCents must be an integer' },
    },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    imageUrl: { type: String, default: null, maxlength: 500 },

    nameKey: { type: String, required: true, select: false },
    categoryKey: { type: String, required: true },
    searchText: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

productSchema.plugin(tenantPlugin);

productSchema.pre('validate', function deriveKeys() {
  this.nameKey = normalizeText(this.name ?? '');
  this.categoryKey = normalizeText(this.category ?? '');
  this.searchText = normalizeText(`${this.name ?? ''} ${this.category ?? ''} ${this.description ?? ''}`);
});

productSchema.index({ companyId: 1, nameKey: 1 }, { unique: true });
productSchema.index({ companyId: 1, categoryKey: 1, priceCents: 1 });
productSchema.index({ companyId: 1, createdAt: -1 });

export type Product = InferSchemaType<typeof productSchema>;
export type ProductDocument = HydratedDocument<Product>;

export const ProductModel = model('Product', productSchema);
