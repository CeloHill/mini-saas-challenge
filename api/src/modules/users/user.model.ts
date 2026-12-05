import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ROLES } from '../../shared/auth/auth-context.js';
import { crossCollectionGuard } from '../../shared/tenancy/tenant.plugin.js';
import { USER_NAME_MAX_LENGTH } from './user.limits.js';

// Not tenant-scoped: login happens before a tenant exists. This companyId defines each request's tenant.
const userSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: USER_NAME_MAX_LENGTH },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: 'user' },
    tokenVersion: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);
userSchema.plugin(crossCollectionGuard);

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;

export const UserModel = model('User', userSchema);
