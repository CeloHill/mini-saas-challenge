import { loadEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../db/connection.js';
import { ensureIndexes } from '../db/models.js';
import { PasswordHasher } from '../modules/auth/password.js';
import { seedDatabase } from './seed-database.js';

async function main(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    throw new Error('The demo seed is disabled in production: it creates accounts with a public password.');
  }

  await connectDatabase(env.MONGODB_URI);
  await ensureIndexes();
  const summary = await seedDatabase(new PasswordHasher(env.BCRYPT_COST));

  const lines = ['', `Seed complete. Password for every account: ${summary.password}`, ''];
  for (const company of summary.companies) {
    lines.push(`${company.name} (${company.products} products) · invite code: ${company.inviteCode}`);
    for (const user of company.users) lines.push(`  ${user.role.padEnd(5)}  ${user.email}`);
    lines.push('');
  }
  console.log(lines.join('\n'));
  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  console.error('Seed failed:', error);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
