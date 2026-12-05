import { randomBytes } from 'node:crypto';

const INVITE_CODE_BYTES = 16;

export const INVITE_CODE_MAX_LENGTH = 64;

export function generateInviteCode(): string {
  return randomBytes(INVITE_CODE_BYTES).toString('base64url');
}
