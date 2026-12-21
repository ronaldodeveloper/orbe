import type { AuthUser, User } from '../entities/identity';

export interface StoredRefreshToken {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface AuthRepository {
  findByEmail(email: string): Promise<AuthUser | null>;
  findAuthById(id: string): Promise<AuthUser | null>;
  findUserById(id: string): Promise<User | null>;
  saveRefreshToken(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findRefreshToken(tokenHash: string): Promise<StoredRefreshToken | null>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}
