import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { crossCollectionGuard } from '../../shared/tenancy/tenant.plugin.js';
import { COMPANY_NAME_MAX_LENGTH } from './company.limits.js';

// The tenant itself, so it is not tenant-scoped.
const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: COMPANY_NAME_MAX_LENGTH },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    inviteCode: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true },
);
companySchema.plugin(crossCollectionGuard);

export type Company = InferSchemaType<typeof companySchema>;
export type CompanyDocument = HydratedDocument<Company>;

export const CompanyModel = model('Company', companySchema);
