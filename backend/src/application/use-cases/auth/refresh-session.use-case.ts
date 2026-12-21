import { randomUUID } from 'node:crypto';
import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { TokenService } from '../../../domain/gateways/token.service';
import { UnauthorizedError } from '../../../domain/errors/domain-error';
import { env } from '../../../config/env';
import { toUserDto, type AuthResult } from '../../dtos/auth.dto';
import { hashToken } from './login.use-case';

export class RefreshSessionUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly tokenService: TokenService,
  ) {}

  async execute(refreshToken: string): Promise<AuthResult> {
    const payload = this.tokenService.verifyRefresh(refreshToken);
    const tokenHash = hashToken(refreshToken);
    const stored = await this.authRepository.findRefreshToken(tokenHash);

    if (!stored || stored.userId !== payload.sub) {
      throw new UnauthorizedError('Sessão inválida. Entre novamente.');
    }

    // Reuso de refresh token já rotacionado invalida todas as sessões do usuário.
    if (stored.revokedAt) {
      await this.authRepository.revokeAllForUser(stored.userId);
      throw new UnauthorizedError('Sessão comprometida. Entre novamente.');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('Sessão expirada. Entre novamente.');
    }

    const user = await this.authRepository.findUserById(stored.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Usuário inativo.');
    }

    await this.authRepository.revokeRefreshToken(tokenHash);

    const accessToken = this.tokenService.signAccess({ sub: user.id, role: user.role });
    const newRefreshToken = this.tokenService.signRefresh({ sub: user.id, jti: randomUUID() });
    const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.authRepository.saveRefreshToken({
      userId: user.id,
      tokenHash: hashToken(newRefreshToken),
      expiresAt: refreshExpiresAt,
    });

    return { user: toUserDto(user), accessToken, refreshToken: newRefreshToken, refreshExpiresAt };
  }
}
