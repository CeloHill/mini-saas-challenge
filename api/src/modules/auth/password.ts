import bcrypt from 'bcryptjs';

export const PASSWORD_MIN_LENGTH = 8;

// bcrypt ignores anything past 72 bytes, so longer passwords are refused instead of truncated.
export const PASSWORD_MAX_BYTES = 72;

export class PasswordHasher {
  private dummyHash: string | undefined;

  constructor(private readonly cost: number) {}

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.cost);
  }

  // Dummy hash for unknown users, so timing does not reveal which e-mails exist.
  async verify(password: string, hash: string | undefined): Promise<boolean> {
    this.dummyHash ??= await bcrypt.hash('timing-equalizer-password', this.cost);
    const matches = await bcrypt.compare(password, hash ?? this.dummyHash);
    return hash !== undefined && matches;
  }
}
