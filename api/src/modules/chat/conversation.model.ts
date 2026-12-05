import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { tenantField, tenantPlugin } from '../../shared/tenancy/tenant.plugin.js';

const conversationSchema = new Schema(
  {
    ...tenantField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
  },
  { timestamps: true },
);

conversationSchema.plugin(tenantPlugin);
conversationSchema.index({ companyId: 1, userId: 1, updatedAt: -1 });

export type Conversation = InferSchemaType<typeof conversationSchema>;
export type ConversationDocument = HydratedDocument<Conversation>;

export const ConversationModel = model('Conversation', conversationSchema);
