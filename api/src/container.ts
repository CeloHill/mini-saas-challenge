import type { Env } from './config/env.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { authenticate } from './modules/auth/auth.middleware.js';
import { AuthService } from './modules/auth/auth.service.js';
import { PasswordHasher } from './modules/auth/password.js';
import { SessionCookie } from './modules/auth/session-cookie.js';
import { TokenService } from './modules/auth/token.service.js';
import { CompanyRepository } from './modules/companies/company.repository.js';
import { DemoController } from './modules/demo/demo.controller.js';
import { DemoService } from './modules/demo/demo.service.js';
import { ProductController } from './modules/products/product.controller.js';
import { ProductRepository } from './modules/products/product.repository.js';
import { ProductService } from './modules/products/product.service.js';
import { UserRepository } from './modules/users/user.repository.js';

export function buildContainer(env: Env) {
  const users = new UserRepository();
  const companies = new CompanyRepository();

  const tokens = new TokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN_SECONDS);
  const sessionCookie = new SessionCookie({
    secure: env.SESSION_COOKIE_SECURE,
    maxAgeSeconds: env.JWT_EXPIRES_IN_SECONDS,
  });
  const passwords = new PasswordHasher(env.BCRYPT_COST);

  const authService = new AuthService(users, companies, passwords, tokens);
  const productService = new ProductService(new ProductRepository());

  return {
    env,
    authenticate: authenticate({ cookie: sessionCookie, tokens, users }),
    controllers: {
      auth: new AuthController(authService, sessionCookie),
      products: new ProductController(productService),
      demo: env.DEMO_MODE ? new DemoController(new DemoService(users)) : null,
    },
  };
}

export type Container = ReturnType<typeof buildContainer>;
