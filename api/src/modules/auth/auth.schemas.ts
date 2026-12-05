import { z } from 'zod';
import { EMAIL_MAX_LENGTH } from '../../shared/validation.js';
import { COMPANY_NAME_MAX_LENGTH } from '../companies/company.limits.js';
import { INVITE_CODE_MAX_LENGTH } from '../companies/invite-code.js';
import { USER_NAME_MAX_LENGTH } from '../users/user.limits.js';
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from './password.js';

const LOGIN_PASSWORD_MAX_LENGTH = 200;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('E-mail inválido.').max(EMAIL_MAX_LENGTH, 'E-mail muito longo.'));

const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES,
    `A senha pode ter no máximo ${PASSWORD_MAX_BYTES} bytes.`,
  );

const name = z.string().trim().min(2, 'Informe seu nome.').max(USER_NAME_MAX_LENGTH, 'Nome muito longo.');

// The client never picks role or company; extra fields such as role are stripped.
export const registerSchema = z
  .object({
    name,
    email,
    password,
    companyName: z
      .string()
      .trim()
      .min(2, 'Informe o nome da empresa.')
      .max(COMPANY_NAME_MAX_LENGTH, 'Nome da empresa muito longo.')
      .optional(),
    inviteCode: z
      .string()
      .trim()
      .min(1, 'Informe o código de convite.')
      .max(INVITE_CODE_MAX_LENGTH, 'Código de convite inválido.')
      .optional(),
  })
  .transform(({ companyName, inviteCode, ...account }, ctx) => {
    if (companyName && !inviteCode) return { ...account, mode: 'create' as const, companyName };
    if (inviteCode && !companyName) return { ...account, mode: 'join' as const, inviteCode };
    ctx.addIssue({
      code: 'custom',
      path: ['companyName'],
      message: 'Informe o nome de uma nova empresa ou um código de convite (apenas um dos dois).',
    });
    return z.NEVER;
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha.').max(LOGIN_PASSWORD_MAX_LENGTH, 'Senha muito longa.'),
});

export type RegisterInput = z.output<typeof registerSchema>;
export type LoginInput = z.output<typeof loginSchema>;
