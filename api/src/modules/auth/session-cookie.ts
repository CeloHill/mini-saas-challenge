import type { CookieOptions, Request, Response } from 'express';
import { readCookie } from '../../shared/http/cookies.js';

// HttpOnly blocks script access (XSS); SameSite=Strict keeps other sites from sending it.
export class SessionCookie {
  readonly name: string;
  private readonly options: CookieOptions;
  private readonly maxAgeMs: number;

  constructor(settings: { secure: boolean; maxAgeSeconds: number }) {
    this.name = settings.secure ? '__Host-session' : 'session';
    this.options = { httpOnly: true, secure: settings.secure, sameSite: 'strict', path: '/' };
    this.maxAgeMs = settings.maxAgeSeconds * 1000;
  }

  read(req: Request): string | undefined {
    return readCookie(req.headers.cookie, this.name);
  }

  write(res: Response, token: string): void {
    res.cookie(this.name, token, { ...this.options, maxAge: this.maxAgeMs });
  }

  clear(res: Response): void {
    res.clearCookie(this.name, this.options);
  }
}
