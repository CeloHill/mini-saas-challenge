import type { PasswordHasher } from '../modules/auth/password.js';
import { CompanyModel } from '../modules/companies/company.model.js';
import { generateInviteCode } from '../modules/companies/invite-code.js';
import { DEMO_PASSWORD, demoCompanies } from '../modules/demo/demo-data.js';
import { amountToCents } from '../modules/products/product.mapper.js';
import { ProductModel } from '../modules/products/product.model.js';
import { UserModel } from '../modules/users/user.model.js';
import { logger } from '../shared/logger.js';
import { runAsSystem } from '../shared/tenancy/tenant-context.js';
import { normalizeText } from '../shared/text.js';

export interface SeedSummary {
  companies: Array<{
    name: string;
    inviteCode: string;
    products: number;
    users: Array<{ email: string; role: string }>;
  }>;
  password: string;
}

// For SEED_ON_START: seeds only a database without the demo companies, so a container restart never
// undoes what the evaluator changed. npm run seed still restores the demo data on demand.
export async function seedIfMissing(passwords: PasswordHasher): Promise<boolean> {
  const slugs = demoCompanies.map((company) => company.slug);
  const existing = await runAsSystem('seed', () => CompanyModel.countDocuments({ slug: { $in: slugs } }));
  if (existing === slugs.length) return false;
  await seedDatabase(passwords);
  return true;
}

// Idempotent upserts; runAsSystem is the only path that works without a tenant.
export async function seedDatabase(passwords: PasswordHasher): Promise<SeedSummary> {
  return runAsSystem('seed', async () => {
    const passwordHash = await passwords.hash(DEMO_PASSWORD);
    const summary: SeedSummary = { companies: [], password: DEMO_PASSWORD };

    for (const seed of demoCompanies) {
      const company = await CompanyModel.findOneAndUpdate(
        { slug: seed.slug },
        { $set: { name: seed.name }, $setOnInsert: { slug: seed.slug, inviteCode: generateInviteCode() } },
        { upsert: true, returnDocument: 'after', projection: '+inviteCode' },
      ).orFail();

      for (const user of seed.users) {
        await UserModel.findOneAndUpdate(
          { email: user.email },
          {
            $set: { name: user.name, role: user.role, passwordHash },
            $setOnInsert: { email: user.email, companyId: company._id, tokenVersion: 0 },
          },
          { upsert: true },
        );
      }

      for (const product of seed.products) {
        const nameKey = normalizeText(product.name);
        await ProductModel.findOneAndUpdate(
          { companyId: company._id, nameKey },
          {
            $set: {
              name: product.name,
              description: product.description,
              priceCents: amountToCents(product.price),
              category: product.category,
              categoryKey: normalizeText(product.category),
              imageUrl: product.imageUrl,
              searchText: normalizeText(`${product.name} ${product.category} ${product.description}`),
            },
            $setOnInsert: { companyId: company._id, nameKey },
          },
          { upsert: true, runValidators: true },
        );
      }

      summary.companies.push({
        name: company.name,
        inviteCode: company.inviteCode,
        products: seed.products.length,
        users: seed.users.map((u) => ({ email: u.email, role: u.role })),
      });
    }

    logger.info({ companies: summary.companies.map((c) => c.name) }, 'seed complete');
    return summary;
  });
}
