import { query } from '../database/postgres.pool';
import type { ChannelRepository } from '../../domain/repositories/channel.repository';
import type {
  Channel,
  ChannelProvider,
  ChannelPublic,
  ChannelStatus,
} from '../../domain/entities/channel';
import { normalizeTheme, sanitizeChannelMetadata } from './mappers';

interface ChannelRow {
  id: string;
  brand_id: string;
  name: string;
  provider: ChannelProvider;
  phone_number: string;
  external_instance_id: string | null;
  external_phone_number_id: string | null;
  status: ChannelStatus;
  webhook_secret: string;
  metadata: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

interface ChannelPublicRow extends ChannelRow {
  brand_name: string | null;
  brand_slug: string | null;
  brand_theme: unknown;
}

const CHANNEL_SELECT = `
  SELECT id, brand_id, name, provider, phone_number, external_instance_id, external_phone_number_id,
         status, webhook_secret, metadata, created_at, updated_at
  FROM channels
`;

function mapChannel(row: ChannelRow): Channel {
  return {
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    provider: row.provider,
    phoneNumber: row.phone_number,
    externalInstanceId: row.external_instance_id,
    externalPhoneNumberId: row.external_phone_number_id,
    status: row.status,
    webhookSecret: row.webhook_secret,
    metadata: row.metadata ?? {},
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export function mapChannelPublic(row: ChannelPublicRow): ChannelPublic {
  const metadata = sanitizeChannelMetadata(row.metadata);
  return {
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    provider: row.provider,
    phoneNumber: row.phone_number,
    externalPhoneNumberId: row.external_phone_number_id,
    status: row.status,
    mode: metadata.sandbox === true ? 'SANDBOX' : 'LIVE',
    metadata,
    brand:
      row.brand_name && row.brand_slug
        ? {
            id: row.brand_id,
            name: row.brand_name,
            slug: row.brand_slug,
            theme: normalizeTheme(row.brand_theme),
          }
        : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class PostgresChannelRepository implements ChannelRepository {
  async listPublicByBrands(brandIds: string[]): Promise<ChannelPublic[]> {
    if (brandIds.length === 0) return [];
    const result = await query<ChannelPublicRow>(
      `SELECT ch.id, ch.brand_id, ch.name, ch.provider, ch.phone_number, ch.external_instance_id,
              ch.external_phone_number_id, ch.status, ch.webhook_secret, ch.metadata, ch.created_at, ch.updated_at,
              b.name AS brand_name, b.slug AS brand_slug, b.theme_config AS brand_theme
       FROM channels ch
       LEFT JOIN brands b ON b.id = ch.brand_id
       WHERE ch.brand_id = ANY($1::uuid[]) AND ch.deleted_at IS NULL
       ORDER BY b.name ASC, ch.created_at ASC`,
      [brandIds],
    );
    return result.rows.map(mapChannelPublic);
  }

  async findById(id: string): Promise<Channel | null> {
    const result = await query<ChannelRow>(
      `${CHANNEL_SELECT} WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapChannel(result.rows[0]) : null;
  }

  async findByExternalPhoneNumberId(externalPhoneNumberId: string): Promise<Channel | null> {
    const result = await query<ChannelRow>(
      `${CHANNEL_SELECT} WHERE external_phone_number_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [externalPhoneNumberId],
    );
    return result.rows[0] ? mapChannel(result.rows[0]) : null;
  }

  async updateStatus(id: string, status: ChannelStatus): Promise<Channel | null> {
    const result = await query<ChannelRow>(
      `UPDATE channels SET status = $2, updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, brand_id, name, provider, phone_number, external_instance_id, external_phone_number_id,
                 status, webhook_secret, metadata, created_at, updated_at`,
      [id, status],
    );
    return result.rows[0] ? mapChannel(result.rows[0]) : null;
  }

  async findPrimaryForTower(brandId: string): Promise<Channel | null> {
    const result = await query<ChannelRow>(
      `${CHANNEL_SELECT}
       WHERE brand_id = $1 AND deleted_at IS NULL
       ORDER BY CASE status WHEN 'CONNECTED' THEN 0 WHEN 'CONNECTING' THEN 1 WHEN 'ERROR' THEN 2 ELSE 3 END,
                created_at ASC
       LIMIT 1`,
      [brandId],
    );
    return result.rows[0] ? mapChannel(result.rows[0]) : null;
  }
}
