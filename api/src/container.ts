import type { Env } from './config/env.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { authenticate } from './modules/auth/auth.middleware.js';
import { AuthService } from './modules/auth/auth.service.js';
import { PasswordHasher } from './modules/auth/password.js';
import { SessionCookie } from './modules/auth/session-cookie.js';
import { TokenService } from './modules/auth/token.service.js';
import { AnthropicGateway, type LlmGateway } from './modules/chat/agent/llm.js';
import { createCatalogTools } from './modules/chat/agent/tools/catalog-tools.js';
import { ToolRegistry } from './modules/chat/agent/tools/tool-registry.js';
import { ChatController } from './modules/chat/chat.controller.js';
import { ChatService } from './modules/chat/chat.service.js';
import { ConversationRepository } from './modules/chat/conversation.repository.js';
import { MessageRepository } from './modules/chat/message.repository.js';
import { CompanyRepository } from './modules/companies/company.repository.js';
import { DemoController } from './modules/demo/demo.controller.js';
import { DemoService } from './modules/demo/demo.service.js';
import { ProductController } from './modules/products/product.controller.js';
import { ProductRepository } from './modules/products/product.repository.js';
import { ProductService } from './modules/products/product.service.js';
import { UploadController } from './modules/uploads/upload.controller.js';
import { LocalDiskStorage, type StorageProvider } from './modules/uploads/storage.js';
import { UserRepository } from './modules/users/user.repository.js';

export interface ContainerOverrides {
  llm?: LlmGateway | null;
  storage?: StorageProvider;
}

export function buildContainer(env: Env, overrides: ContainerOverrides = {}) {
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
  const storage = overrides.storage ?? new LocalDiskStorage(env.UPLOAD_DIR);

  // Without a key the API still starts; only POST /chat answers 503.
  const gateway =
    overrides.llm !== undefined
      ? overrides.llm
      : env.ANTHROPIC_API_KEY
        ? new AnthropicGateway({
            apiKey: env.ANTHROPIC_API_KEY,
            model: env.ANTHROPIC_MODEL,
            effort: env.ANTHROPIC_EFFORT,
            maxTokens: env.ANTHROPIC_MAX_TOKENS,
            refusalFallback: env.ANTHROPIC_REFUSAL_FALLBACK,
          })
        : null;

  const chatService = new ChatService({
    conversations: new ConversationRepository(),
    messages: new MessageRepository(),
    companies,
    tools: new ToolRegistry(createCatalogTools(productService)),
    gateway,
    maxIterations: env.CHAT_MAX_ITERATIONS,
    historyMessages: env.CHAT_HISTORY_MESSAGES,
  });

  return {
    env,
    chatConfigured: gateway !== null,
    chatService,
    authenticate: authenticate({ cookie: sessionCookie, tokens, users }),
    controllers: {
      auth: new AuthController(authService, sessionCookie),
      products: new ProductController(productService),
      chat: new ChatController(chatService),
      uploads: new UploadController(storage),
      demo: env.DEMO_MODE ? new DemoController(new DemoService(users)) : null,
    },
  };
}

export type Container = ReturnType<typeof buildContainer>;
