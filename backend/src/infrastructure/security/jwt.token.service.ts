import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
  TokenService,
} from '../../domain/gateways/token.service';
import { UnauthorizedError } from '../../domain/errors/domain-error';
import { ROLES, type Role } from '../../domain/entities/identity';

interface OrbeJwtPayload extends JwtPayload {
  typ?: 'access' | 'refresh';
  role?: Role;
  jti?: string;
}

export class JwtTokenService implements TokenService {
  signAccess(payload: AccessTokenPayload): string {
    const options: SignOptions = {
      expiresIn: env.ACCESS_TOKEN_TTL as SignOptions['expiresIn'],
      issuer: 'orbe-crm',
      audience: 'orbe-web',
    };
    return jwt.sign({ role: payload.role, typ: 'access' }, env.JWT_ACCESS_SECRET, {
      ...options,
      subject: payload.sub,
    });
  }

  signRefresh(payload: RefreshTokenPayload): string {
    const options: SignOptions = {
      expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` as SignOptions['expiresIn'],
      issuer: 'orbe-crm',
      audience: 'orbe-web',
    };
    return jwt.sign({ typ: 'refresh', jti: payload.jti }, env.JWT_REFRESH_SECRET, {
      ...options,
      subject: payload.sub,
    });
  }

  verifyAccess(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        issuer: 'orbe-crm',
        audience: 'orbe-web',
      }) as OrbeJwtPayload;

      if (decoded.typ !== 'access' || !decoded.sub || !decoded.role || !ROLES.includes(decoded.role)) {
        throw new UnauthorizedError('Token de acesso inválido.');
      }
      return { sub: decoded.sub, role: decoded.role };
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new UnauthorizedError('Sessão expirada ou inválida.');
    }
  }

  verifyRefresh(token: string): RefreshTokenPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
        issuer: 'orbe-crm',
        audience: 'orbe-web',
      }) as OrbeJwtPayload;

      if (decoded.typ !== 'refresh' || !decoded.sub || !decoded.jti) {
        throw new UnauthorizedError('Token de renovação inválido.');
      }
      return { sub: decoded.sub, jti: decoded.jti };
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new UnauthorizedError('Sessão expirada. Entre novamente.');
    }
  }
}
