import { query } from '../database/postgres.pool';
import type { AuthRepository, StoredRefreshToken } from '../../domain/repositories/auth.repository';
import type { AuthUser, Role, User } from '../../domain/entities/identity';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  avatar_url: string | null;
  is_active: boolean;
  created_at: Date;
  brand_ids: string[] | null;
}

const USER_SELECT = `
  SELECT u.id, u.name, u.email, u.password_hash, u.role, u.avatar_url, u.is_active, u.created_at,
         CASE
           WHEN u.role = 'SUPER_ADMIN' THEN COALESCE(
             (SELECT ARRAY_AGG(b.id::text ORDER BY b.created_at) FROM brands b WHERE b.deleted_at IS NULL),
             '{}'
           )
           ELSE COALESCE(
             ARRAY_AGG(ub.brand_id::text) FILTER (WHERE ub.brand_id IS NOT NULL),
             '{}'
           )
         END AS brand_ids
  FROM users u
  LEFT JOIN user_brands ub ON ub.user_id = u.id
`;

function mapUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    avatarUrl: row.avatar_url,
    isActive: row.is_active,
    brandIds: row.brand_ids ?? [],
    createdAt: new Date(row.created_at),
  };
}

export class PostgresAuthRepository implements AuthRepository {
  async findByEmail(email: string): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `${USER_SELECT} WHERE lower(u.email) = lower($1) AND u.deleted_at IS NULL GROUP BY u.id LIMIT 1`,
      [email],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async findAuthById(id: string): Promise<AuthUser | null> {
    const result = await query<UserRow>(
      `${USER_SELECT} WHERE u.id = $1 AND u.deleted_at IS NULL GROUP BY u.id LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const authUser = await this.findAuthById(id);
    if (!authUser) return null;
    const { passwordHash: _passwordHash, ...user } = authUser;
    return user;
  }

  async saveRefreshToken(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
      [input.userId, input.tokenHash, input.expiresAt],
    );
  }

  async findRefreshToken(tokenHash: string): Promise<StoredRefreshToken | null> {
    const result = await query<{
      id: string;
      user_id: string;
      expires_at: Date;
      revoked_at: Date | null;
    }>(
      `SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1 LIMIT 1`,
      [tokenHash],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      expiresAt: new Date(row.expires_at),
      revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
    };
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash],
    );
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
  }
}
