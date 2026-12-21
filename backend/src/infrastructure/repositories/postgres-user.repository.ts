import { query } from '../database/postgres.pool';
import type { UserRepository } from '../../domain/repositories/user.repository';
import type { Role, TeamMember, User } from '../../domain/entities/identity';

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatar_url: string | null;
  is_active: boolean;
  created_at: Date;
  brand_ids: string[] | null;
}

export class PostgresUserRepository implements UserRepository {
  async findById(id: string): Promise<User | null> {
    const result = await query<UserRow>(
      `SELECT u.id, u.name, u.email, u.role, u.avatar_url, u.is_active, u.created_at,
              CASE
                WHEN u.role = 'SUPER_ADMIN' THEN COALESCE(
                  (SELECT ARRAY_AGG(b.id::text ORDER BY b.created_at) FROM brands b WHERE b.deleted_at IS NULL),
                  '{}'
                )
                ELSE COALESCE(ARRAY_AGG(ub.brand_id::text) FILTER (WHERE ub.brand_id IS NOT NULL), '{}')
              END AS brand_ids
       FROM users u
       LEFT JOIN user_brands ub ON ub.user_id = u.id
       WHERE u.id = $1 AND u.deleted_at IS NULL
       GROUP BY u.id
       LIMIT 1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      avatarUrl: row.avatar_url,
      isActive: row.is_active,
      brandIds: row.brand_ids ?? [],
      createdAt: new Date(row.created_at),
    };
  }

  async findAssignableForBrand(brandId: string): Promise<TeamMember[]> {
    const result = await query<{
      id: string;
      name: string;
      email: string;
      role: Role;
      avatar_url: string | null;
    }>(
      `SELECT u.id, u.name, u.email, u.role, u.avatar_url
       FROM users u
       LEFT JOIN user_brands ub ON ub.user_id = u.id AND ub.brand_id = $1
       WHERE u.is_active = TRUE
         AND u.deleted_at IS NULL
         AND u.role <> 'PARTNER'
         AND (u.role = 'SUPER_ADMIN' OR ub.brand_id IS NOT NULL)
       GROUP BY u.id
       ORDER BY CASE u.role
         WHEN 'SUPER_ADMIN' THEN 1 WHEN 'MANAGER' THEN 2 WHEN 'SDR' THEN 3 ELSE 4 END, u.name`,
      [brandId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      avatarUrl: row.avatar_url,
    }));
  }
}
