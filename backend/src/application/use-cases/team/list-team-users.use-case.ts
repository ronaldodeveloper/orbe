import type { AccessContext, User } from '../../../domain/entities/identity';
import type { TeamRepository } from '../../../domain/repositories/team.repository';
import { assertRole } from '../../services/access';

export class ListTeamUsersUseCase {
  constructor(private readonly teamRepository: TeamRepository) {}

  async execute(ctx: AccessContext): Promise<User[]> {
    assertRole(ctx, 'SUPER_ADMIN');
    return this.teamRepository.listAll();
  }
}
