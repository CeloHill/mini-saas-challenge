import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { tenantField, tenantPlugin } from '../../shared/tenancy/tenant.plugin.js';

export const MESSAGE_STATUSES = ['complete', 'aborted', 'error'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

const toolCallSchema = new Schema(
  {
    name: { type: String, required: true },
    input: { type: Schema.Types.Mixed, default: {} },
    ok: { type: Boolean, required: true },
    summary: { type: String, default: '' },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    ...tenantField,
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, default: '' },
    status: { type: String, enum: MESSAGE_STATUSES, required: true, default: 'complete' },
    toolCalls: { type: [toolCallSchema], default: [] },
    model: { type: String, default: null },
    stopReason: { type: String, default: null },
    usage: {
      inputTokens: { type: Number, default: 0 },
      outputTokens: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);

messageSchema.plugin(tenantPlugin);
messageSchema.index({ companyId: 1, conversationId: 1, createdAt: -1 });

export type Message = InferSchemaType<typeof messageSchema>;
export type MessageDocument = HydratedDocument<Message>;

export const MessageModel = model('Message', messageSchema);
