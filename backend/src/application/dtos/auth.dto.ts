import type { User } from '../../domain/entities/identity';

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: User['role'];
  avatarUrl: string | null;
  brandIds: string[];
  createdAt: Date;
}

export interface AuthResult {
  user: UserDto;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    brandIds: user.brandIds,
    createdAt: user.createdAt,
  };
}
