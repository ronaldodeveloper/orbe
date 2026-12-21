import { query, withTransaction } from '../database/postgres.pool';
import type {
  CreateTeamUserInput,
  TeamRepository,
  UpdateTeamUserInput,
} from '../../domain/repositories/team.repository';
import type { Role, User } from '../../domain/entities/identity';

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

const USER_SELECT = `
  SELECT u.id, u.name, u.email, u.role, u.avatar_url, u.is_active, u.created_at,
         CASE
           WHEN u.role = 'SUPER_ADMIN' THEN COALESCE(
             (SELECT ARRAY_AGG(b.id::text ORDER BY b.created_at) FROM brands b WHERE b.deleted_at IS NULL),
             '{}'
           )
           ELSE COALESCE(ARRAY_AGG(ub.brand_id::text) FILTER (WHERE ub.brand_id IS NOT NULL), '{}')
         END AS brand_ids
  FROM users u
  LEFT JOIN user_brands ub ON ub.user_id = u.id
`;

function mapUser(row: UserRow): User {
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

export class PostgresTeamRepository implements TeamRepository {
  async listAll(): Promise<User[]> {
    const result = await query<UserRow>(
      `${USER_SELECT}
       WHERE u.deleted_at IS NULL
       GROUP BY u.id
       ORDER BY u.created_at ASC, u.name ASC`,
    );
    return result.rows.map(mapUser);
  }

  async findById(id: string): Promise<User | null> {
    const result = await query<UserRow>(
      `${USER_SELECT}
       WHERE u.id = $1 AND u.deleted_at IS NULL
       GROUP BY u.id
       LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async emailExists(email: string, excludeId?: string): Promise<boolean> {
    const result = await query(
      `SELECT 1 FROM users
       WHERE lower(email) = lower($1)
         AND ($2::uuid IS NULL OR id <> $2::uuid)
       LIMIT 1`,
      [email, excludeId ?? null],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async countActiveSuperAdmins(excludeId: string): Promise<number> {
    const result = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM users
       WHERE role = 'SUPER_ADMIN'
         AND is_active = TRUE
         AND deleted_at IS NULL
         AND id <> $1::uuid`,
      [excludeId],
    );
    return result.rows[0]?.count ?? 0;
  }

  async existingBrandIds(brandIds: string[]): Promise<string[]> {
    if (brandIds.length === 0) return [];
    const result = await query<{ id: string }>(
      `SELECT id::text AS id
       FROM brands
       WHERE deleted_at IS NULL AND id = ANY($1::uuid[])`,
      [brandIds],
    );
    return result.rows.map((row) => row.id);
  }

  async create(input: CreateTeamUserInput): Promise<User> {
    const userId = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [input.name, input.email, input.passwordHash, input.role, input.isActive],
      );
      const newUserId = result.rows[0].id;

      if (input.role !== 'SUPER_ADMIN' && input.brandIds.length > 0) {
        await client.query(
          `INSERT INTO user_brands (user_id, brand_id)
           SELECT $1::uuid, brand_id
           FROM unnest($2::uuid[]) AS brand_id
           ON CONFLICT DO NOTHING`,
          [newUserId, input.brandIds],
        );
      }

      return newUserId;
    });

    const user = await this.findById(userId);
    if (!user) throw new Error('Falha ao carregar usuário recém-criado.');
    return user;
  }

  async update(id: string, input: UpdateTeamUserInput): Promise<User | null> {
    const changed = await withTransaction(async (client) => {
      const sets: string[] = [];
      const params: unknown[] = [];
      let index = 1;

      const push = (column: string, value: unknown) => {
        sets.push(`${column} = $${index}`);
        params.push(value);
        index += 1;
      };

      if (input.name !== undefined) push('name', input.name);
      if (input.email !== undefined) push('email', input.email);
      if (input.passwordHash !== undefined) push('password_hash', input.passwordHash);
      if (input.role !== undefined) push('role', input.role);
      if (input.isActive !== undefined) push('is_active', input.isActive);

      if (sets.length > 0) {
        sets.push('updated_at = NOW()');
        params.push(id);
        const result = await client.query(
          `UPDATE users SET ${sets.join(', ')}
           WHERE id = $${index}::uuid AND deleted_at IS NULL
           RETURNING id`,
          params,
        );
        if ((result.rowCount ?? 0) === 0) return false;
      } else {
        const result = await client.query(
          `SELECT 1 FROM users WHERE id = $1::uuid AND deleted_at IS NULL`,
          [id],
        );
        if ((result.rowCount ?? 0) === 0) return false;
      }

      if (input.brandIds !== undefined) {
        await client.query(`DELETE FROM user_brands WHERE user_id = $1::uuid`, [id]);
        if (input.brandIds.length > 0) {
          await client.query(
            `INSERT INTO user_brands (user_id, brand_id)
             SELECT $1::uuid, brand_id
             FROM unnest($2::uuid[]) AS brand_id
             ON CONFLICT DO NOTHING`,
            [id, input.brandIds],
          );
        }
      }

      return true;
    });

    if (!changed) return null;
    return this.findById(id);
  }

  async softDelete(id: string): Promise<boolean> {
    const result = await query(
      `UPDATE users
       SET deleted_at = NOW(), is_active = FALSE, updated_at = NOW()
       WHERE id = $1::uuid AND deleted_at IS NULL`,
      [id],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
