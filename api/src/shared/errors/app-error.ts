export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Dados inválidos.', details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class BadRequestError extends AppError {
  constructor(code: string, message: string, status = 400) {
    super(status, code, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Autenticação necessária.', code = 'UNAUTHORIZED') {
    super(401, code, message);
  }
}

export class InvalidTokenError extends UnauthorizedError {
  constructor() {
    super('Sessão inválida ou expirada.', 'INVALID_TOKEN');
  }
}

// Same answer for an unknown e-mail and a wrong password, so neither is revealed.
export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para esta ação.', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Recurso não encontrado.') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(code: string, message: string) {
    super(409, code, message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Conteúdo maior que o permitido.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Muitas requisições. Tente novamente em instantes.') {
    super(429, 'TOO_MANY_REQUESTS', message);
  }
}

export class InternalError extends AppError {
  constructor() {
    super(500, 'INTERNAL_ERROR', 'Erro interno. Tente novamente.');
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(code: string, message: string) {
    super(503, code, message);
  }
}

export class UpstreamError extends AppError {
  constructor(code: string, message: string, status = 502) {
    super(status, code, message);
  }
}
