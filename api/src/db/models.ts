import { CompanyModel } from '../modules/companies/company.model.js';
import { ProductModel } from '../modules/products/product.model.js';
import { UserModel } from '../modules/users/user.model.js';

const allModels = [CompanyModel, UserModel, ProductModel];

export async function ensureIndexes(): Promise<void> {
  await Promise.all(allModels.map((m) => m.init()));
}
