import type { Model } from 'mongoose';
import { allModels } from '../../src/db/models.js';
import { runAsSystem } from '../../src/shared/tenancy/tenant-context.js';

// deleteMany instead of dropDatabase, which would also drop the unique indexes.
export async function clearDatabase(): Promise<void> {
  await runAsSystem('test cleanup', async () => {
    for (const model of allModels as Array<Model<unknown>>) await model.deleteMany({});
  });
}
