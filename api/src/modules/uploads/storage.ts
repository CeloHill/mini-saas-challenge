import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export type ImageExtension = 'png' | 'jpg' | 'webp';

// Storage port: local disk here, an S3-like provider in production without touching the rest.
export interface StorageProvider {
  saveImage(companyId: string, data: Buffer, extension: ImageExtension): Promise<{ url: string }>;
}

export class LocalDiskStorage implements StorageProvider {
  readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
  }

  async saveImage(companyId: string, data: Buffer, extension: ImageExtension): Promise<{ url: string }> {
    // One folder per company and a random name: no client-supplied name ever reaches the disk.
    const dir = join(this.rootDir, companyId);
    await mkdir(dir, { recursive: true });
    const fileName = `${randomUUID()}.${extension}`;
    await writeFile(join(dir, fileName), data, { flag: 'wx' });
    return { url: `/uploads/${companyId}/${fileName}` };
  }
}

// The format comes from the leading bytes, never from the client's mimetype or name. No SVG: it can carry scripts.
export function detectImageType(data: Buffer): ImageExtension | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString('ascii') === 'RIFF' &&
    data.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}
