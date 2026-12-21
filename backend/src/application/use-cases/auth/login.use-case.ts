import { createHash, randomUUID } from 'node:crypto';
import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { PasswordHasher, TokenService } from '../../../domain/gateways/token.service';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { UnauthorizedError } from '../../../domain/errors/domain-error';
import { env } from '../../../config/env';
import { toUserDto, type AuthResult } from '../../dtos/auth.dto';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class LoginUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(input: { email: string; password: string; ip?: string }): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const authUser = await this.authRepository.findByEmail(email);
    const genericError = new UnauthorizedError('E-mail ou senha inválidos.');

    if (!authUser) {
      // Comparação "dummy" para reduzir diferença de tempo entre e-mail inexistente e senha errada.
      await this.passwordHasher.compare(input.password, '$2b$10$d0mREZf3VXfYL5pbM.AXWuXr/i0jN9F07Yaf/mZM2on38SGleLHRi');
      throw genericError;
    }
    if (!authUser.isActive) throw genericError;

    const passwordMatches = await this.passwordHasher.compare(input.password, authUser.passwordHash);
    if (!passwordMatches) throw genericError;

    const jti = randomUUID();
    const accessToken = this.tokenService.signAccess({ sub: authUser.id, role: authUser.role });
    const refreshToken = this.tokenService.signRefresh({ sub: authUser.id, jti });
    const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.authRepository.saveRefreshToken({
      userId: authUser.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiresAt,
    });

    const { passwordHash: _passwordHash, ...user } = authUser;
    await this.auditRepository.record({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'user',
      entityId: user.id,
      payload: { email: user.email, role: user.role },
      ip: input.ip,
    });

    return { user: toUserDto(user), accessToken, refreshToken, refreshExpiresAt };
  }
}
