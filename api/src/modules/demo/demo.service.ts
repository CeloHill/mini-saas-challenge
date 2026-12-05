import type { UserRepository } from '../users/user.repository.js';
import { DEMO_PASSWORD, demoCompanies, type DemoAccount } from './demo-data.js';

export interface DemoAccountsView {
  password: string;
  companies: Array<{ name: string; accounts: DemoAccount[] }>;
}

export class DemoService {
  constructor(private readonly users: UserRepository) {}

  // Lists only accounts the seed already created.
  async listAccounts(): Promise<DemoAccountsView> {
    const emails = demoCompanies.flatMap((company) => company.users.map((user) => user.email));
    const existing = new Set(await this.users.findExistingEmails(emails));
    const companies = demoCompanies
      .map((company) => ({
        name: company.name,
        accounts: company.users
          .filter((user) => existing.has(user.email))
          .map(({ name, email, role }) => ({ name, email, role })),
      }))
      .filter((company) => company.accounts.length > 0);
    return { password: DEMO_PASSWORD, companies };
  }
}
