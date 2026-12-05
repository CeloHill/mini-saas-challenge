import { randomBytes } from 'node:crypto';
import type { AuthContext, Role } from '../../shared/auth/auth-context.js';
import {
  BadRequestError,
  InvalidCredentialsError,
  InvalidTokenError,
  NotFoundError,
} from '../../shared/errors/app-error.js';
import { logger } from '../../shared/logger.js';
import { normalizeText } from '../../shared/text.js';
import type { CompanyRepository, CompanyView } from '../companies/company.repository.js';
import { generateInviteCode } from '../companies/invite-code.js';
import { EmailInUseError } from '../users/user.errors.js';
import type { UserRecord, UserRepository } from '../users/user.repository.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { PasswordHasher } from './password.js';
import type { TokenClaims, TokenService } from './token.service.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
}

export interface SessionView {
  user: PublicUser;
  company: CompanyView;
}

export interface IssuedSession {
  token: string;
  view: SessionView;
}

// The invite code lets anyone join the company, so only admins receive it.
export function canSeeInviteCode(role: Role): boolean {
  return role === 'admin';
}

const SLUG_BASE_MAX_LENGTH = 40;
const SLUG_SUFFIX_BYTES = 3;
const FALLBACK_SLUG = 'empresa';

function slugify(name: string): string {
  const base =
    normalizeText(name)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, SLUG_BASE_MAX_LENGTH) || FALLBACK_SLUG;
  return `${base}-${randomBytes(SLUG_SUFFIX_BYTES).toString('hex')}`;
}

function toPublicUser(user: UserRecord): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.companyId };
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly companies: CompanyRepository,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<IssuedSession> {
    if (await this.users.existsByEmail(input.email)) throw new EmailInUseError();
    const passwordHash = await this.passwords.hash(input.password);
    const account = { name: input.name, email: input.email, passwordHash };

    if (input.mode === 'join') {
      const company = await this.companies.findByInviteCode(input.inviteCode);
      if (!company) throw new BadRequestError('INVALID_INVITE', 'Código de convite inválido.');
      const user = await this.users.create({ ...account, companyId: company.id, role: 'user' });
      return this.issue(user, company);
    }

    // No transaction (works on a standalone mongod): undo the company if the admin fails.
    const company = await this.companies.create({
      name: input.companyName,
      slug: slugify(input.companyName),
      inviteCode: generateInviteCode(),
    });
    try {
      const user = await this.users.create({ ...account, companyId: company.id, role: 'admin' });
      return this.issue(user, company);
    } catch (error) {
      await this.companies.deleteById(company.id).catch((cleanupError: unknown) => {
        logger.error({ err: cleanupError, companyId: company.id }, 'could not remove the company of a failed sign-up');
      });
      throw error;
    }
  }

  async login(input: LoginInput): Promise<IssuedSession> {
    const user = await this.users.findByEmailWithPassword(input.email);
    const valid = await this.passwords.verify(input.password, user?.passwordHash);
    if (!user || !valid) throw new InvalidCredentialsError();
    const company = await this.companies.findById(user.companyId, { withInviteCode: canSeeInviteCode(user.role) });
    if (!company) throw new InvalidCredentialsError();
    return this.issue(user, company);
  }

  async me(auth: AuthContext): Promise<SessionView> {
    const company = await this.companies.findById(auth.companyId, { withInviteCode: canSeeInviteCode(auth.role) });
    if (!company) throw new NotFoundError('Empresa não encontrada.');
    const user = { id: auth.userId, name: auth.name, email: auth.email, role: auth.role, companyId: auth.companyId };
    return { user, company };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    let claims: TokenClaims;
    try {
      claims = this.tokens.verify(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) return;
      throw error;
    }
    const user = await this.users.findById(claims.sub);
    if (user && user.tokenVersion === claims.tv) await this.users.incrementTokenVersion(user.id);
  }

  private issue(user: UserRecord, company: CompanyView): IssuedSession {
    const token = this.tokens.sign({ sub: user.id, tv: user.tokenVersion });
    const visibleCompany = canSeeInviteCode(user.role) ? company : { id: company.id, name: company.name };
    return { token, view: { user: toPublicUser(user), company: visibleCompany } };
  }
}
