import { ConflictError } from '../../shared/errors/app-error.js';

export class EmailInUseError extends ConflictError {
  constructor() {
    super('EMAIL_IN_USE', 'Este e-mail já está cadastrado.');
  }
}
