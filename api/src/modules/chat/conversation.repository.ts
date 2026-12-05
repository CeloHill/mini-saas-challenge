import { Types } from 'mongoose';
import { isObjectIdString } from '../../shared/validation.js';
import { ConversationModel } from './conversation.model.js';

export interface ConversationView {
  id: string;
  title: string;
  updatedAt: string;
}

export class ConversationRepository {
  async create(companyId: string, userId: string, title: string): Promise<ConversationView> {
    const doc = await ConversationModel.create({
      companyId: new Types.ObjectId(companyId),
      userId: new Types.ObjectId(userId),
      title,
    });
    return { id: doc.id as string, title: doc.title, updatedAt: doc.updatedAt.toISOString() };
  }

  // On top of the company scope, a conversation is private to the user who started it.
  async findForUser(companyId: string, userId: string, id: string): Promise<ConversationView | null> {
    if (!isObjectIdString(id)) return null;
    const doc = await ConversationModel.findOne({
      _id: id,
      companyId: new Types.ObjectId(companyId),
      userId: new Types.ObjectId(userId),
    }).lean();
    return doc ? { id: doc._id.toHexString(), title: doc.title, updatedAt: doc.updatedAt.toISOString() } : null;
  }

  async listForUser(companyId: string, userId: string, limit = 20): Promise<ConversationView[]> {
    const docs = await ConversationModel.find({
      companyId: new Types.ObjectId(companyId),
      userId: new Types.ObjectId(userId),
    })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean();
    return docs.map((doc) => ({ id: doc._id.toHexString(), title: doc.title, updatedAt: doc.updatedAt.toISOString() }));
  }

  async touch(companyId: string, id: string): Promise<void> {
    await ConversationModel.updateOne(
      { _id: id, companyId: new Types.ObjectId(companyId) },
      { $set: { updatedAt: new Date() } },
    );
  }
}
