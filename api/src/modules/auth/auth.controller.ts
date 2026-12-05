import type { Request, Response } from 'express';
import { requireAuth } from '../../shared/auth/auth-context.js';
import { parseInput } from '../../shared/validation.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';
import type { SessionCookie } from './session-cookie.js';

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly cookie: SessionCookie,
  ) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const { token, view } = await this.service.register(parseInput(registerSchema, req.body));
    this.cookie.write(res, token);
    res.status(201).json(view);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const { token, view } = await this.service.login(parseInput(loginSchema, req.body));
    this.cookie.write(res, token);
    res.json(view);
  };

  me = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.service.me(requireAuth(req)));
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    await this.service.logout(this.cookie.read(req));
    this.cookie.clear(res);
    res.status(204).end();
  };
}
