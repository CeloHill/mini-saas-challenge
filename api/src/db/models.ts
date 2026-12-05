import { ConversationModel } from '../modules/chat/conversation.model.js';
import { MessageModel } from '../modules/chat/message.model.js';
import { CompanyModel } from '../modules/companies/company.model.js';
import { ProductModel } from '../modules/products/product.model.js';
import { UserModel } from '../modules/users/user.model.js';

export const allModels = [CompanyModel, UserModel, ProductModel, ConversationModel, MessageModel];

export async function ensureIndexes(): Promise<void> {
  await Promise.all(allModels.map((m) => m.init()));
}
