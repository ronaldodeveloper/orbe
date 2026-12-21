import type { AccessContext, Role, User } from '../../../domain/entities/identity';
import { ConflictError } from '../../../domain/errors/domain-error';
import type { PasswordHasher } from '../../../domain/gateways/token.service';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { TeamRepository } from '../../../domain/repositories/team.repository';
import { assertRole } from '../../services/access';
import { resolveTeamBrandIds } from '../../services/team-scope';

export interface CreateTeamUserDto {
  name: string;
  email: string;
  password: string;
  role: Role;
  brandIds?: string[];
  isActive?: boolean;
}

export class CreateTeamUserUseCase {
  constructor(
    private readonly teamRepository: TeamRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, input: CreateTeamUserDto, ip?: string): Promise<User> {
    assertRole(ctx, 'SUPER_ADMIN');

    const email = input.email.trim().toLowerCase();
    if (await this.teamRepository.emailExists(email)) {
      throw new ConflictError('Já existe um usuário com este e-mail.');
    }

    const brandIds = await resolveTeamBrandIds(this.teamRepository, input.role, input.brandIds);
    const passwordHash = await this.passwordHasher.hash(input.password);

    const user = await this.teamRepository.create({
      name: input.name.trim(),
      email,
      passwordHash,
      role: input.role,
      isActive: input.isActive ?? true,
      brandIds,
    });

    await this.auditRepository.record({
      userId: ctx.userId,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: user.id,
      payload: { name: user.name, email: user.email, role: user.role, brandIds: user.brandIds },
      ip,
    });

    return user;
  }
}
