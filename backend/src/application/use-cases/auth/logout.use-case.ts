import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { AccessContext } from '../../../domain/entities/identity';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { hashToken } from './login.use-case';

export class LogoutUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(refreshToken: string | undefined, ctx?: AccessContext, ip?: string): Promise<void> {
    if (refreshToken) {
      await this.authRepository.revokeRefreshToken(hashToken(refreshToken));
    }
    if (ctx) {
      await this.auditRepository.record({
        userId: ctx.userId,
        action: 'AUTH_LOGOUT',
        entityType: 'user',
        entityId: ctx.userId,
        ip,
      });
    }
  }
}
