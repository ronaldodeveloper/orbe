import type { AccessContext, Role, User } from '../../../domain/entities/identity';
import { ConflictError, NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { PasswordHasher } from '../../../domain/gateways/token.service';
import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { TeamRepository, UpdateTeamUserInput } from '../../../domain/repositories/team.repository';
import { assertRole } from '../../services/access';
import { resolveTeamBrandIds } from '../../services/team-scope';

export interface UpdateTeamUserDto {
  name?: string;
  email?: string;
  password?: string;
  role?: Role;
  brandIds?: string[];
  isActive?: boolean;
}

export class UpdateTeamUserUseCase {
  constructor(
    private readonly teamRepository: TeamRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly authRepository: AuthRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, userId: string, input: UpdateTeamUserDto, ip?: string): Promise<User> {
    assertRole(ctx, 'SUPER_ADMIN');

    const existing = await this.teamRepository.findById(userId);
    if (!existing) throw new NotFoundError('Usuário não encontrado.');

    const isSelf = existing.id === ctx.userId;
    const finalRole = input.role ?? existing.role;
    const roleChanged = finalRole !== existing.role;

    if (isSelf && roleChanged) {
      throw new ValidationError('Você não pode alterar o seu próprio perfil.');
    }
    if (isSelf && input.isActive === false) {
      throw new ValidationError('Você não pode desativar sua própria conta.');
    }

    const isRemovingSuperAdmin =
      existing.role === 'SUPER_ADMIN' &&
      existing.isActive &&
      (finalRole !== 'SUPER_ADMIN' || input.isActive === false);
    if (isRemovingSuperAdmin) {
      const remaining = await this.teamRepository.countActiveSuperAdmins(existing.id);
      if (remaining === 0) {
        throw new ValidationError('É necessário manter ao menos um Super Admin ativo.');
      }
    }

    const patch: UpdateTeamUserInput = {};
    const changedFields: string[] = [];

    if (input.name !== undefined) {
      patch.name = input.name.trim();
      changedFields.push('name');
    }

    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();
      if (email !== existing.email) {
        if (await this.teamRepository.emailExists(email, existing.id)) {
          throw new ConflictError('Já existe um usuário com este e-mail.');
        }
        patch.email = email;
        changedFields.push('email');
      }
    }

    if (input.role !== undefined) {
      patch.role = input.role;
      changedFields.push('role');
    }

    if (input.isActive !== undefined) {
      patch.isActive = input.isActive;
      changedFields.push('isActive');
    }

    // Escopo de marcas: SUPER_ADMIN é global; os demais exigem vínculo válido.
    if (finalRole === 'SUPER_ADMIN') {
      if (roleChanged || input.brandIds !== undefined) {
        patch.brandIds = [];
        changedFields.push('brandIds');
      }
    } else if (input.brandIds !== undefined || roleChanged) {
      if (input.brandIds === undefined && roleChanged) {
        throw new ValidationError('Selecione ao menos uma marca para o novo perfil deste usuário.');
      }
      patch.brandIds = await resolveTeamBrandIds(this.teamRepository, finalRole, input.brandIds);
      changedFields.push('brandIds');
    }

    let passwordChanged = false;
    if (input.password !== undefined) {
      patch.passwordHash = await this.passwordHasher.hash(input.password);
      passwordChanged = true;
    }

    const updated = await this.teamRepository.update(existing.id, patch);
    if (!updated) throw new NotFoundError('Usuário não encontrado.');

    const deactivated = existing.isActive && updated.isActive === false;
    const reactivated = !existing.isActive && updated.isActive === true;

    if (passwordChanged || deactivated) {
      await this.authRepository.revokeAllForUser(existing.id);
    }

    if (deactivated) {
      await this.auditRepository.record({
        userId: ctx.userId,
        action: 'USER_DEACTIVATED',
        entityType: 'user',
        entityId: existing.id,
        payload: { email: updated.email, role: updated.role },
        ip,
      });
    } else if (reactivated) {
      await this.auditRepository.record({
        userId: ctx.userId,
        action: 'USER_REACTIVATED',
        entityType: 'user',
        entityId: existing.id,
        payload: { email: updated.email, role: updated.role },
        ip,
      });
    }

    if (passwordChanged) {
      await this.auditRepository.record({
        userId: ctx.userId,
        action: 'USER_PASSWORD_RESET',
        entityType: 'user',
        entityId: existing.id,
        payload: { email: updated.email },
        ip,
      });
    }

    const profileChanged = changedFields.length > 0;
    if (profileChanged) {
      await this.auditRepository.record({
        userId: ctx.userId,
        action: 'USER_UPDATED',
        entityType: 'user',
        entityId: existing.id,
        payload: {
          changes: changedFields,
          email: updated.email,
          role: updated.role,
          brandIds: updated.brandIds,
        },
        ip,
      });
    }

    return updated;
  }
}
