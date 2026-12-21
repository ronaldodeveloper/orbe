import { query, withTransaction } from '../database/postgres.pool';
import type {
  BrandRepository,
  CreateBrandInput,
  UpdateBrandInput,
} from '../../domain/repositories/brand.repository';
import type { AiConfig, Brand, CustomFieldSchema } from '../../domain/entities/brand';
import type { Role } from '../../domain/entities/identity';
import {
  normalizeAiConfig,
  normalizeCustomFields,
  normalizeTheme,
} from './mappers';

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  theme_config: unknown;
  custom_fields_schema: unknown;
  ai_config: unknown;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export const DEFAULT_PIPELINE_STAGES: Array<{
  name: string;
  color: string;
  isWon?: boolean;
  isLost?: boolean;
}> = [
  { name: 'Novo Lead', color: '#64748B' },
  { name: 'Triagem IA', color: '#8B5CF6' },
  { name: 'Qualificando', color: '#0EA5E9' },
  { name: 'Proposta Enviada', color: '#F59E0B' },
  { name: 'Negociação', color: '#F97316' },
  { name: 'Ganho', color: '#10B981', isWon: true },
  { name: 'Perdido', color: '#EF4444', isLost: true },
];

function mapBrand(row: BrandRow): Brand {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoUrl: row.logo_url,
    theme: normalizeTheme(row.theme_config),
    customFields: normalizeCustomFields(row.custom_fields_schema),
    aiConfig: normalizeAiConfig(row.ai_config),
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

const BRAND_SELECT = `
  SELECT id, name, slug, logo_url, theme_config, custom_fields_schema, ai_config, is_active, created_at, updated_at
  FROM brands
`;

export class PostgresBrandRepository implements BrandRepository {
  async listForUser(userId: string, role: Role): Promise<Brand[]> {
    if (role === 'SUPER_ADMIN') {
      const result = await query<BrandRow>(
        `${BRAND_SELECT} WHERE deleted_at IS NULL ORDER BY created_at ASC`,
      );
      return result.rows.map(mapBrand);
    }

    const result = await query<BrandRow>(
      `${BRAND_SELECT}
       WHERE deleted_at IS NULL
         AND id IN (SELECT brand_id FROM user_brands WHERE user_id = $1)
       ORDER BY created_at ASC`,
      [userId],
    );
    return result.rows.map(mapBrand);
  }

  async findById(id: string): Promise<Brand | null> {
    const result = await query<BrandRow>(`${BRAND_SELECT} WHERE id = $1 AND deleted_at IS NULL LIMIT 1`, [id]);
    return result.rows[0] ? mapBrand(result.rows[0]) : null;
  }

  async findBySlug(slug: string): Promise<Brand | null> {
    const result = await query<BrandRow>(
      `${BRAND_SELECT} WHERE lower(slug) = lower($1) AND deleted_at IS NULL LIMIT 1`,
      [slug],
    );
    return result.rows[0] ? mapBrand(result.rows[0]) : null;
  }

  async slugExists(slug: string): Promise<boolean> {
    const result = await query(`SELECT 1 FROM brands WHERE lower(slug) = lower($1) LIMIT 1`, [slug]);
    return (result.rowCount ?? 0) > 0;
  }

  async create(input: CreateBrandInput): Promise<Brand> {
    const brandId = await withTransaction(async (client) => {
      const brandResult = await client.query<{ id: string }>(
        `INSERT INTO brands (name, slug, theme_config, custom_fields_schema, ai_config, is_active)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)
         RETURNING id`,
        [
          input.name,
          input.slug,
          JSON.stringify(input.theme),
          JSON.stringify(input.customFields),
          JSON.stringify(input.aiConfig),
          input.isActive,
        ],
      );
      const newBrandId = brandResult.rows[0].id;

      const pipelineResult = await client.query<{ id: string }>(
        `INSERT INTO pipelines (brand_id, name, is_default) VALUES ($1, $2, TRUE) RETURNING id`,
        [newBrandId, 'Funil Comercial'],
      );
      const pipelineId = pipelineResult.rows[0].id;

      for (const [index, stage] of DEFAULT_PIPELINE_STAGES.entries()) {
        await client.query(
          `INSERT INTO pipeline_stages (pipeline_id, brand_id, name, position, color, is_won, is_lost)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [pipelineId, newBrandId, stage.name, index, stage.color, stage.isWon ?? false, stage.isLost ?? false],
        );
      }

      return newBrandId;
    });

    const brand = await this.findById(brandId);
    if (!brand) throw new Error('Falha ao carregar marca recém-criada.');
    return brand;
  }

  async update(id: string, input: UpdateBrandInput): Promise<Brand | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let index = 1;

    const push = (column: string, value: unknown, cast = '') => {
      sets.push(`${column} = $${index}${cast}`);
      params.push(value);
      index += 1;
    };

    if (input.name !== undefined) push('name', input.name);
    if (input.slug !== undefined) push('slug', input.slug);
    if (input.logoUrl !== undefined) push('logo_url', input.logoUrl);
    if (input.theme !== undefined) push('theme_config', JSON.stringify(input.theme), '::jsonb');
    if (input.customFields !== undefined) {
      push('custom_fields_schema', JSON.stringify(input.customFields), '::jsonb');
    }
    if (input.aiConfig !== undefined) push('ai_config', JSON.stringify(input.aiConfig), '::jsonb');
    if (input.isActive !== undefined) push('is_active', input.isActive);

    if (sets.length === 0) return this.findById(id);

    sets.push('updated_at = NOW()');
    params.push(id);
    const result = await query<BrandRow>(
      `UPDATE brands SET ${sets.join(', ')} WHERE id = $${index} AND deleted_at IS NULL
       RETURNING id, name, slug, logo_url, theme_config, custom_fields_schema, ai_config, is_active, created_at, updated_at`,
      params,
    );
    return result.rows[0] ? mapBrand(result.rows[0]) : null;
  }

  async updateAiConfig(id: string, config: AiConfig): Promise<Brand | null> {
    return this.update(id, { aiConfig: config });
  }
}

export type { CustomFieldSchema };
