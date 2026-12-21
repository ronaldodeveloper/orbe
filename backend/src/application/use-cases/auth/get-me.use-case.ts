import type { AuthRepository } from '../../../domain/repositories/auth.repository';
import { UnauthorizedError } from '../../../domain/errors/domain-error';
import { toUserDto, type UserDto } from '../../dtos/auth.dto';

export class GetMeUseCase {
  constructor(private readonly authRepository: AuthRepository) {}

  async execute(userId: string): Promise<UserDto> {
    const user = await this.authRepository.findUserById(userId);
    if (!user || !user.isActive) throw new UnauthorizedError('Sessão inválida.');
    return toUserDto(user);
  }
}
