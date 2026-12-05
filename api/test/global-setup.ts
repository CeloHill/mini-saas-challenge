import { rm } from 'node:fs/promises';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

// One in-memory mongod for the whole run, each file with its own database. The version is pinned in the root
// package.json (config.mongodbMemoryServer), the same one npm install downloads, matching the compose image.
let server: MongoMemoryServer | undefined;

export async function setup(project: TestProject): Promise<void> {
  server = await MongoMemoryServer.create();
  project.provide('mongoUri', server.getUri());
}

export async function teardown(): Promise<void> {
  await server?.stop();
  await rm('tmp-test-uploads', { recursive: true, force: true });
}

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}
