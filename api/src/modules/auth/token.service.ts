import jwt from 'jsonwebtoken';
import { InvalidTokenError } from '../../shared/errors/app-error.js';

const ISSUER = 'mini-saas-api';
const AUDIENCE = 'mini-saas-web';
const ALGORITHM = 'HS256';

export interface TokenClaims {
  sub: string;
  tv: number;
}

// Only user id and version: role and company are reloaded on every request.
export class TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresInSeconds: number,
  ) {}

  sign(claims: TokenClaims): string {
    return jwt.sign({ tv: claims.tv }, this.secret, {
      algorithm: ALGORITHM,
      subject: claims.sub,
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: this.expiresInSeconds,
    });
  }

  verify(token: string): TokenClaims {
    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, this.secret, { algorithms: [ALGORITHM], issuer: ISSUER, audience: AUDIENCE });
    } catch {
      throw new InvalidTokenError();
    }
    if (typeof payload === 'string' || typeof payload.sub !== 'string' || typeof payload.tv !== 'number') {
      throw new InvalidTokenError();
    }
    return { sub: payload.sub, tv: payload.tv };
  }
}
