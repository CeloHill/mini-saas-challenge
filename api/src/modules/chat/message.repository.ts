import { Types } from 'mongoose';
import { MessageModel, type MessageStatus } from './message.model.js';

export interface StoredToolCall {
  name: string;
  input: unknown;
  ok: boolean;
  summary: string;
}

export interface MessageView {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: MessageStatus;
  toolCalls: StoredToolCall[];
  createdAt: string;
}

export interface NewMessage {
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  status: MessageStatus;
  toolCalls?: StoredToolCall[];
  model?: string | null;
  stopReason?: string | null;
  usage?: { inputTokens: number; outputTokens: number };
}

type LeanMessage = {
  _id: Types.ObjectId;
  role: 'user' | 'assistant';
  content?: string | null;
  status: MessageStatus;
  toolCalls?: StoredToolCall[];
  createdAt: Date;
};

function toView(doc: LeanMessage): MessageView {
  return {
    id: doc._id.toHexString(),
    role: doc.role,
    content: doc.content ?? '',
    status: doc.status,
    toolCalls: (doc.toolCalls ?? []).map((t) => ({ name: t.name, input: t.input, ok: t.ok, summary: t.summary })),
    createdAt: doc.createdAt.toISOString(),
  };
}

export class MessageRepository {
  async create(companyId: string, message: NewMessage): Promise<void> {
    await MessageModel.create({
      ...message,
      companyId: new Types.ObjectId(companyId),
      conversationId: new Types.ObjectId(message.conversationId),
      userId: new Types.ObjectId(message.userId),
    });
  }

  // Latest complete messages, oldest first, to resend to the model.
  async recentComplete(companyId: string, conversationId: string, limit: number): Promise<MessageView[]> {
    if (limit === 0) return [];
    const docs = await MessageModel.find({
      companyId: new Types.ObjectId(companyId),
      conversationId: new Types.ObjectId(conversationId),
      status: 'complete',
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean<LeanMessage[]>();
    return docs.reverse().map(toView);
  }

  // Latest messages, oldest first: a long conversation opens on its most recent part.
  async listForConversation(companyId: string, conversationId: string, limit = 200): Promise<MessageView[]> {
    const docs = await MessageModel.find({
      companyId: new Types.ObjectId(companyId),
      conversationId: new Types.ObjectId(conversationId),
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean<LeanMessage[]>();
    return docs.reverse().map(toView);
  }
}
