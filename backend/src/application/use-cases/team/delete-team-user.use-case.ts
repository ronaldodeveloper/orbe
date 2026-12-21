import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { TeamRepository } from '../../../domain/repositories/team.repository';
import { assertRole } from '../../services/access';

export class DeleteTeamUserUseCase {
  constructor(
    private readonly teamRepository: TeamRepository,
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, userId: string, ip?: string): Promise<void> {
    assertRole(ctx, 'SUPER_ADMIN');

    if (userId === ctx.userId) {
      throw new ValidationError('Você não pode excluir sua própria conta.');
    }

    const existing = await this.teamRepository.findById(userId);
    if (!existing) throw new NotFoundError('Usuário não encontrado.');

    if (existing.role === 'SUPER_ADMIN' && existing.isActive) {
      const remaining = await this.teamRepository.countActiveSuperAdmins(existing.id);
      if (remaining === 0) {
        throw new ValidationError('É necessário manter ao menos um Super Admin ativo.');
      }
    }

    const deleted = await this.teamRepository.softDelete(existing.id);
    if (!deleted) throw new NotFoundError('Usuário não encontrado.');

    await this.authRepository.revokeAllForUser(existing.id);

    await this.auditRepository.record({
      userId: ctx.userId,
      action: 'USER_DELETED',
      entityType: 'user',
      entityId: existing.id,
      payload: { name: existing.name, email: existing.email, role: existing.role },
      ip,
    });
  }
}
