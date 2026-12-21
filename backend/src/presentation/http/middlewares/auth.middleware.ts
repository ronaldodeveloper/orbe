import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { TokenService } from '../../../domain/gateways/token.service';
import { UnauthorizedError } from '../../../domain/errors/domain-error';

export function createAuthMiddleware(deps: {
  authRepository: AuthRepository;
  brandRepository: BrandRepository;
  tokenService: TokenService;
}): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Token de acesso ausente.');
      }
      const token = header.slice('Bearer '.length).trim();
      const payload = deps.tokenService.verifyAccess(token);

      const user = await deps.authRepository.findUserById(payload.sub);
      if (!user || !user.isActive) throw new UnauthorizedError('Sessão inválida ou usuário inativo.');

      // Recalcula o escopo de marcas a cada requisição: alterações de permissão têm efeito imediato.
      const brands = await deps.brandRepository.listForUser(user.id, user.role);
      req.auth = {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        brandIds: brands.map((brand) => brand.id),
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
