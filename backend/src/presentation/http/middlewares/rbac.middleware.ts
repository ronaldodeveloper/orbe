import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Role } from '../../../domain/entities/identity';
import { ForbiddenError, UnauthorizedError } from '../../../domain/errors/domain-error';

export function requireRoles(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new UnauthorizedError());
    if (!roles.includes(req.auth.role)) {
      return next(new ForbiddenError('Seu perfil não tem permissão para executar esta ação.'));
    }
    return next();
  };
}

export function requireInternal(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(new UnauthorizedError());
  if (req.auth.role === 'PARTNER') {
    return next(new ForbiddenError('O portal do parceiro não tem acesso aos canais internos de atendimento.'));
  }
  return next();
}
