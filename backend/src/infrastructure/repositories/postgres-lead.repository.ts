import { query } from '../database/postgres.pool';
import type {
  ContactFilter,
  CreateLeadEventInput,
  CreateLeadInput,
  LeadPatch,
  LeadRepository,
  UpdateContactInput,
  UpsertContactInput,
} from '../../domain/repositories/lead.repository';
import type {
  ContactRecord,
  ContactWithContext,
  Lead,
  LeadEvent,
  LeadStatus,
  PipelineBoard,
  PipelineStage,
  PipelineStageWithLeads,
} from '../../domain/entities/crm';
import { safeColor } from './mappers';

interface ContactRow {
  id: string;
  brand_id: string;
  name: string;
  phone: string;
  email: string | null;
  document: string | null;
  custom_data: Record<string, unknown> | null;
  tags: string[] | null;
  created_at: Date;
  updated_at: Date;
}

interface ContactContextRow extends ContactRow {
  brand_name: string;
  brand_slug: string;
  brand_primary: string | null;
  stage_name: string | null;
  stage_color: string | null;
  lead_status: LeadStatus | null;
  estimated_value: string | number | null;
  assigned_user_name: string | null;
}

interface LeadRow {
  id: string;
  brand_id: string;
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  contact_tags: string[] | null;
  pipeline_id: string;
  stage_id: string;
  stage_name: string;
  stage_color: string;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  partner_user_id: string | null;
  source_channel_id: string | null;
  estimated_value: string | number;
  loss_reason: string | null;
  status: LeadStatus;
  created_at: Date;
  updated_at: Date;
}

interface EventRow {
  id: string;
  lead_id: string;
  conversation_id: string | null;
  user_id: string | null;
  user_name: string | null;
  event_type: string;
  description: string;
  payload: Record<string, unknown> | null;
  created_at: Date;
}

const LEAD_SELECT = `
  SELECT l.id, l.brand_id, l.contact_id, ct.name AS contact_name, ct.phone AS contact_phone,
         ct.tags AS contact_tags, l.pipeline_id, l.stage_id, s.name AS stage_name, s.color AS stage_color,
         l.assigned_user_id, u.name AS assigned_user_name, l.partner_user_id, l.source_channel_id,
         l.estimated_value, l.loss_reason, l.status, l.created_at, l.updated_at
  FROM leads l
  JOIN contacts ct ON ct.id = l.contact_id
  JOIN pipeline_stages s ON s.id = l.stage_id
  LEFT JOIN users u ON u.id = l.assigned_user_id
`;

function mapContact(row: ContactRow): ContactRecord {
  return {
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    document: row.document,
    customData: row.custom_data ?? {},
    tags: row.tags ?? [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function mapLead(row: LeadRow): Lead {
  return {
    id: row.id,
    brandId: row.brand_id,
    contactId: row.contact_id,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    contactTags: row.contact_tags ?? [],
    pipelineId: row.pipeline_id,
    stageId: row.stage_id,
    stageName: row.stage_name,
    stageColor: row.stage_color,
    assignedUserId: row.assigned_user_id,
    assignedUserName: row.assigned_user_name,
    partnerUserId: row.partner_user_id,
    sourceChannelId: row.source_channel_id,
    estimatedValue: Number(row.estimated_value),
    lossReason: row.loss_reason,
    status: row.status,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class PostgresLeadRepository implements LeadRepository {
  async listContacts(brandIds: string[], filter: ContactFilter = {}): Promise<ContactWithContext[]> {
    if (brandIds.length === 0) return [];
    const params: unknown[] = [brandIds];
    let sql = `
      SELECT ct.id, ct.brand_id, ct.name, ct.phone, ct.email, ct.document, ct.custom_data, ct.tags,
             ct.created_at, ct.updated_at,
             b.name AS brand_name, b.slug AS brand_slug,
             b.theme_config->>'primary' AS brand_primary,
             s.name AS stage_name, s.color AS stage_color,
             l.status AS lead_status, l.estimated_value, u.name AS assigned_user_name
      FROM contacts ct
      JOIN brands b ON b.id = ct.brand_id
      LEFT JOIN LATERAL (
        SELECT l.*
        FROM leads l
        WHERE l.contact_id = ct.id AND l.brand_id = ct.brand_id AND l.deleted_at IS NULL
        ORDER BY l.updated_at DESC
        LIMIT 1
      ) l ON TRUE
      LEFT JOIN pipeline_stages s ON s.id = l.stage_id
      LEFT JOIN users u ON u.id = l.assigned_user_id
      WHERE ct.brand_id = ANY($1::uuid[]) AND ct.deleted_at IS NULL
    `;
    if (filter.brandId) {
      params.push(filter.brandId);
      sql += ` AND ct.brand_id = $${params.length}::uuid`;
    }
    if (filter.search) {
      params.push(`%${filter.search}%`);
      sql += ` AND (ct.name ILIKE $${params.length} OR ct.phone ILIKE $${params.length} OR COALESCE(ct.email, '') ILIKE $${params.length} OR COALESCE(ct.document, '') ILIKE $${params.length})`;
    }
    sql += ` ORDER BY ct.updated_at DESC LIMIT 300`;
    const result = await query<ContactContextRow>(sql, params);
    return result.rows.map((row) => ({
      ...mapContact(row),
      brandName: row.brand_name,
      brandSlug: row.brand_slug,
      brandPrimary: safeColor(row.brand_primary, '#6366F1'),
      stageName: row.stage_name,
      stageColor: row.stage_color,
      leadStatus: row.lead_status,
      estimatedValue: row.estimated_value !== null ? Number(row.estimated_value) : null,
      assignedUserName: row.assigned_user_name,
    }));
  }

  async findContactById(id: string): Promise<ContactRecord | null> {
    const result = await query<ContactRow>(
      `SELECT id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at
       FROM contacts WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapContact(result.rows[0]) : null;
  }

  async findContactByPhone(brandId: string, phone: string): Promise<ContactRecord | null> {
    const result = await query<ContactRow>(
      `SELECT id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at
       FROM contacts WHERE brand_id = $1 AND phone = $2 AND deleted_at IS NULL LIMIT 1`,
      [brandId, phone],
    );
    return result.rows[0] ? mapContact(result.rows[0]) : null;
  }

  async upsertContact(input: UpsertContactInput): Promise<ContactRecord> {
    const result = await query<ContactRow>(
      `INSERT INTO contacts (brand_id, name, phone, email, document, custom_data, tags)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       ON CONFLICT (brand_id, phone) WHERE deleted_at IS NULL
       DO UPDATE SET
         name = EXCLUDED.name,
         email = COALESCE(EXCLUDED.email, contacts.email),
         document = COALESCE(EXCLUDED.document, contacts.document),
         custom_data = contacts.custom_data || EXCLUDED.custom_data,
         tags = ARRAY(SELECT DISTINCT unnest(contacts.tags || EXCLUDED.tags)),
         updated_at = NOW()
       RETURNING id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at`,
      [
        input.brandId,
        input.name,
        input.phone,
        input.email ?? null,
        input.document ?? null,
        JSON.stringify(input.customData ?? {}),
        input.tags ?? [],
      ],
    );
    return mapContact(result.rows[0]);
  }

  async updateContact(id: string, brandId: string, input: UpdateContactInput): Promise<ContactRecord | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let index = 1;
    if (input.name !== undefined) {
      sets.push(`name = $${index++}`);
      params.push(input.name);
    }
    if (input.email !== undefined) {
      sets.push(`email = $${index++}`);
      params.push(input.email);
    }
    if (input.document !== undefined) {
      sets.push(`document = $${index++}`);
      params.push(input.document);
    }
    if (input.customData !== undefined) {
      sets.push(`custom_data = $${index++}::jsonb`);
      params.push(JSON.stringify(input.customData));
    }
    if (input.tags !== undefined) {
      sets.push(`tags = $${index++}`);
      params.push(input.tags);
    }
    if (sets.length === 0) return this.findContactById(id);
    sets.push('updated_at = NOW()');
    params.push(id, brandId);
    const result = await query<ContactRow>(
      `UPDATE contacts SET ${sets.join(', ')}
       WHERE id = $${index} AND brand_id = $${index + 1} AND deleted_at IS NULL
       RETURNING id, brand_id, name, phone, email, document, custom_data, tags, created_at, updated_at`,
      params,
    );
    return result.rows[0] ? mapContact(result.rows[0]) : null;
  }

  async getDefaultBoard(brandId: string): Promise<PipelineBoard | null> {
    const pipelineResult = await query<{ id: string; name: string; is_default: boolean }>(
      `SELECT id, name, is_default FROM pipelines
       WHERE brand_id = $1 AND deleted_at IS NULL
       ORDER BY is_default DESC, created_at ASC LIMIT 1`,
      [brandId],
    );
    const pipeline = pipelineResult.rows[0];
    if (!pipeline) return null;

    const stagesResult = await query<{
      id: string;
      pipeline_id: string;
      name: string;
      position: number;
      color: string;
      is_won: boolean;
      is_lost: boolean;
    }>(
      `SELECT id, pipeline_id, name, position, color, is_won, is_lost
       FROM pipeline_stages WHERE pipeline_id = $1 AND brand_id = $2 ORDER BY position ASC`,
      [pipeline.id, brandId],
    );

    const leadsResult = await query<LeadRow>(
      `${LEAD_SELECT}
       WHERE l.brand_id = $1 AND l.pipeline_id = $2 AND l.deleted_at IS NULL
       ORDER BY l.updated_at DESC`,
      [brandId, pipeline.id],
    );

    const stages: PipelineStageWithLeads[] = stagesResult.rows.map((stage) => ({
      id: stage.id,
      pipelineId: stage.pipeline_id,
      name: stage.name,
      position: stage.position,
      color: stage.color,
      isWon: stage.is_won,
      isLost: stage.is_lost,
      leads: leadsResult.rows.filter((lead) => lead.stage_id === stage.id).map(mapLead),
    }));

    return {
      pipeline: { id: pipeline.id, name: pipeline.name, isDefault: pipeline.is_default },
      stages,
    };
  }

  async findDefaultPipeline(brandId: string): Promise<{ id: string; name: string; isDefault: boolean } | null> {
    const result = await query<{ id: string; name: string; is_default: boolean }>(
      `SELECT id, name, is_default FROM pipelines
       WHERE brand_id = $1 AND deleted_at IS NULL
       ORDER BY is_default DESC, created_at ASC LIMIT 1`,
      [brandId],
    );
    const row = result.rows[0];
    return row ? { id: row.id, name: row.name, isDefault: row.is_default } : null;
  }

  async findStageById(id: string): Promise<(PipelineStage & { brandId: string }) | null> {
    const result = await query<{
      id: string;
      pipeline_id: string;
      brand_id: string;
      name: string;
      position: number;
      color: string;
      is_won: boolean;
      is_lost: boolean;
    }>(
      `SELECT id, pipeline_id, brand_id, name, position, color, is_won, is_lost
       FROM pipeline_stages WHERE id = $1 LIMIT 1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      pipelineId: row.pipeline_id,
      brandId: row.brand_id,
      name: row.name,
      position: row.position,
      color: row.color,
      isWon: row.is_won,
      isLost: row.is_lost,
    };
  }

  async findFirstStage(pipelineId: string): Promise<PipelineStage | null> {
    const result = await query<{
      id: string;
      pipeline_id: string;
      name: string;
      position: number;
      color: string;
      is_won: boolean;
      is_lost: boolean;
    }>(
      `SELECT id, pipeline_id, name, position, color, is_won, is_lost
       FROM pipeline_stages WHERE pipeline_id = $1 ORDER BY position ASC LIMIT 1`,
      [pipelineId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      pipelineId: row.pipeline_id,
      name: row.name,
      position: row.position,
      color: row.color,
      isWon: row.is_won,
      isLost: row.is_lost,
    };
  }

  async findLostStage(pipelineId: string): Promise<PipelineStage | null> {
    const result = await query<{
      id: string;
      pipeline_id: string;
      name: string;
      position: number;
      color: string;
      is_won: boolean;
      is_lost: boolean;
    }>(
      `SELECT id, pipeline_id, name, position, color, is_won, is_lost
       FROM pipeline_stages WHERE pipeline_id = $1 AND is_lost = TRUE ORDER BY position ASC LIMIT 1`,
      [pipelineId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      pipelineId: row.pipeline_id,
      name: row.name,
      position: row.position,
      color: row.color,
      isWon: row.is_won,
      isLost: row.is_lost,
    };
  }

  async findLeadById(id: string): Promise<Lead | null> {
    const result = await query<LeadRow>(`${LEAD_SELECT} WHERE l.id = $1 AND l.deleted_at IS NULL LIMIT 1`, [id]);
    return result.rows[0] ? mapLead(result.rows[0]) : null;
  }

  async createLead(input: CreateLeadInput): Promise<Lead> {
    const result = await query<{ id: string }>(
      `INSERT INTO leads (
         brand_id, contact_id, pipeline_id, stage_id, assigned_user_id, partner_user_id,
         source_channel_id, estimated_value
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        input.brandId,
        input.contactId,
        input.pipelineId,
        input.stageId,
        input.assignedUserId,
        input.partnerUserId ?? null,
        input.sourceChannelId ?? null,
        input.estimatedValue,
      ],
    );
    const lead = await this.findLeadById(result.rows[0].id);
    if (!lead) throw new Error('Falha ao carregar lead criado.');
    return lead;
  }

  async updateLead(id: string, patch: LeadPatch): Promise<void> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let index = 1;
    if (patch.stageId !== undefined) {
      sets.push(`stage_id = $${index++}`);
      params.push(patch.stageId);
    }
    if (patch.assignedUserId !== undefined) {
      sets.push(`assigned_user_id = $${index++}`);
      params.push(patch.assignedUserId);
    }
    if (patch.estimatedValue !== undefined) {
      sets.push(`estimated_value = $${index++}`);
      params.push(patch.estimatedValue);
    }
    if (patch.status !== undefined) {
      sets.push(`status = $${index++}`);
      params.push(patch.status);
    }
    if (patch.lossReason !== undefined) {
      sets.push(`loss_reason = $${index++}`);
      params.push(patch.lossReason);
    }
    if (sets.length === 0) return;
    sets.push('updated_at = NOW()');
    params.push(id);
    await query(`UPDATE leads SET ${sets.join(', ')} WHERE id = $${index} AND deleted_at IS NULL`, params);
  }

  async listLeadsForPartner(partnerUserId: string, brandId: string): Promise<Lead[]> {
    const result = await query<LeadRow>(
      `${LEAD_SELECT}
       WHERE l.partner_user_id = $1 AND l.brand_id = $2 AND l.deleted_at IS NULL
       ORDER BY l.updated_at DESC`,
      [partnerUserId, brandId],
    );
    return result.rows.map(mapLead);
  }

  async listLeadsByBrands(brandIds: string[], partnerUserId?: string): Promise<Lead[]> {
    if (brandIds.length === 0) return [];
    const params: unknown[] = [brandIds];
    let sql = `${LEAD_SELECT} WHERE l.brand_id = ANY($1::uuid[]) AND l.deleted_at IS NULL`;
    if (partnerUserId) {
      params.push(partnerUserId);
      sql += ` AND l.partner_user_id = $${params.length}::uuid`;
    }
    sql += ` ORDER BY l.updated_at DESC LIMIT 500`;
    const result = await query<LeadRow>(sql, params);
    return result.rows.map(mapLead);
  }

  async addEvent(input: CreateLeadEventInput): Promise<LeadEvent> {
    const result = await query<EventRow>(
      `WITH inserted AS (
         INSERT INTO lead_events (brand_id, lead_id, conversation_id, user_id, event_type, description, payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING *
       )
       SELECT i.id, i.lead_id, i.conversation_id, i.user_id, u.name AS user_name, i.event_type,
              i.description, i.payload, i.created_at
       FROM inserted i
       LEFT JOIN users u ON u.id = i.user_id`,
      [
        input.brandId,
        input.leadId,
        input.conversationId ?? null,
        input.userId ?? null,
        input.eventType,
        input.description,
        JSON.stringify(input.payload ?? {}),
      ],
    );
    const row = result.rows[0];
    return {
      id: row.id,
      leadId: row.lead_id,
      conversationId: row.conversation_id,
      userId: row.user_id,
      userName: row.user_name,
      eventType: row.event_type,
      description: row.description,
      payload: row.payload ?? {},
      createdAt: new Date(row.created_at),
    };
  }

  async listEventsByLead(leadId: string, brandId: string, limit = 20): Promise<LeadEvent[]> {
    const result = await query<EventRow>(
      `SELECT e.id, e.lead_id, e.conversation_id, e.user_id, u.name AS user_name, e.event_type,
              e.description, e.payload, e.created_at
       FROM lead_events e
       LEFT JOIN users u ON u.id = e.user_id
       WHERE e.lead_id = $1 AND e.brand_id = $2
       ORDER BY e.created_at DESC
       LIMIT $3`,
      [leadId, brandId, limit],
    );
    return result.rows.map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      conversationId: row.conversation_id,
      userId: row.user_id,
      userName: row.user_name,
      eventType: row.event_type,
      description: row.description,
      payload: row.payload ?? {},
      createdAt: new Date(row.created_at),
    }));
  }
}
