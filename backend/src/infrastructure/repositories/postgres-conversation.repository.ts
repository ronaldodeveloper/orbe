import { query } from '../database/postgres.pool';
import type {
  ConversationFilter,
  ConversationPatch,
  ConversationRepository,
  CreateConversationInput,
  CreateMessageInput,
} from '../../domain/repositories/conversation.repository';
import type {
  ConversationDetail,
  ConversationSummary,
  Message,
  MessageSenderType,
  MessageStatus,
  MessageType,
  QuickReply,
} from '../../domain/entities/crm';
import type { AiMode } from '../../domain/entities/brand';
import type { Role } from '../../domain/entities/identity';
import {
  normalizeAiConfig,
  normalizeCustomFields,
  normalizeTheme,
} from './mappers';

interface ConversationRow {
  id: string;
  brand_id: string;
  channel_id: string;
  contact_id: string;
  lead_id: string | null;
  assigned_user_id: string | null;
  status: 'OPEN' | 'WAITING' | 'CLOSED';
  unread_count: number;
  ai_mode: AiMode;
  last_message_at: Date;
  created_at: Date;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  contact_document: string | null;
  contact_tags: string[] | null;
  contact_custom_data: Record<string, unknown> | null;
  brand_name: string;
  brand_slug: string;
  brand_theme: unknown;
  brand_custom_fields: unknown;
  brand_ai_config: unknown;
  estimated_value: string | number | null;
  lead_status: string | null;
  loss_reason: string | null;
  lead_pipeline_id: string | null;
  stage_id: string | null;
  stage_name: string | null;
  stage_color: string | null;
  stage_is_won: boolean | null;
  stage_is_lost: boolean | null;
  assigned_user_name: string | null;
  assigned_user_role: Role | null;
  assigned_user_avatar: string | null;
  channel_name: string;
  channel_phone_number: string;
  channel_status: 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR';
  channel_provider: 'META_CLOUD' | 'EVOLUTION' | 'GATEWAY';
  last_message_body: string | null;
  last_message_sender_type: MessageSenderType | null;
  last_message_type: MessageType | null;
  last_message_internal: boolean | null;
  last_message_created_at: Date | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  brand_id: string;
  external_message_id: string | null;
  sender_type: MessageSenderType;
  sender_user_id: string | null;
  sender_name: string | null;
  message_type: MessageType;
  body: string;
  media_url: string | null;
  is_internal_note: boolean;
  status: MessageStatus;
  created_at: Date;
}

const CONVERSATION_SELECT = `
  SELECT c.id, c.brand_id, c.channel_id, c.contact_id, c.lead_id, c.assigned_user_id,
         c.status, c.unread_count, c.ai_mode, c.last_message_at, c.created_at,
         ct.name AS contact_name, ct.phone AS contact_phone, ct.email AS contact_email,
         ct.document AS contact_document, ct.tags AS contact_tags, ct.custom_data AS contact_custom_data,
         b.name AS brand_name, b.slug AS brand_slug, b.theme_config AS brand_theme,
         b.custom_fields_schema AS brand_custom_fields, b.ai_config AS brand_ai_config,
         l.estimated_value, l.status AS lead_status, l.loss_reason, l.pipeline_id AS lead_pipeline_id,
         s.id AS stage_id, s.name AS stage_name, s.color AS stage_color,
         s.is_won AS stage_is_won, s.is_lost AS stage_is_lost,
         au.name AS assigned_user_name, au.role AS assigned_user_role, au.avatar_url AS assigned_user_avatar,
         ch.name AS channel_name, ch.phone_number AS channel_phone_number,
         ch.status AS channel_status, ch.provider AS channel_provider,
         lm.body AS last_message_body, lm.sender_type AS last_message_sender_type,
         lm.message_type AS last_message_type, lm.is_internal_note AS last_message_internal,
         lm.created_at AS last_message_created_at
  FROM conversations c
  JOIN contacts ct ON ct.id = c.contact_id
  JOIN brands b ON b.id = c.brand_id
  JOIN channels ch ON ch.id = c.channel_id
  LEFT JOIN leads l ON l.id = c.lead_id AND l.brand_id = c.brand_id
  LEFT JOIN pipeline_stages s ON s.id = l.stage_id AND s.brand_id = c.brand_id
  LEFT JOIN users au ON au.id = c.assigned_user_id
  LEFT JOIN LATERAL (
    SELECT m.body, m.sender_type, m.message_type, m.is_internal_note, m.created_at
    FROM messages m
    WHERE m.conversation_id = c.id AND m.is_internal_note = FALSE
    ORDER BY m.created_at DESC
    LIMIT 1
  ) lm ON TRUE
`;

const MESSAGE_SELECT = `
  SELECT m.id, m.conversation_id, m.brand_id, m.external_message_id, m.sender_type,
         m.sender_user_id, u.name AS sender_name, m.message_type, m.body, m.media_url,
         m.is_internal_note, m.status, m.created_at
  FROM messages m
  LEFT JOIN users u ON u.id = m.sender_user_id
`;

function mapSummary(row: ConversationRow): ConversationSummary {
  return {
    id: row.id,
    brandId: row.brand_id,
    channelId: row.channel_id,
    contactId: row.contact_id,
    leadId: row.lead_id,
    assignedUserId: row.assigned_user_id,
    status: row.status,
    unreadCount: row.unread_count,
    aiMode: row.ai_mode,
    lastMessageAt: new Date(row.last_message_at),
    createdAt: new Date(row.created_at),
    contact: {
      id: row.contact_id,
      name: row.contact_name,
      phone: row.contact_phone,
      email: row.contact_email,
      document: row.contact_document,
      tags: row.contact_tags ?? [],
      customData: row.contact_custom_data ?? {},
    },
    brand: {
      id: row.brand_id,
      name: row.brand_name,
      slug: row.brand_slug,
      theme: normalizeTheme(row.brand_theme),
      customFields: normalizeCustomFields(row.brand_custom_fields),
      aiConfig: normalizeAiConfig(row.brand_ai_config),
    },
    stage:
      row.stage_id && row.stage_name
        ? {
            id: row.stage_id,
            name: row.stage_name,
            color: row.stage_color ?? '#64748B',
            isWon: row.stage_is_won ?? false,
            isLost: row.stage_is_lost ?? false,
          }
        : null,
    assignedUser: row.assigned_user_id
      ? {
          id: row.assigned_user_id,
          name: row.assigned_user_name ?? 'Atendente',
          role: row.assigned_user_role ?? 'AGENT',
          avatarUrl: row.assigned_user_avatar,
        }
      : null,
    channel: {
      id: row.channel_id,
      name: row.channel_name,
      phoneNumber: row.channel_phone_number,
      status: row.channel_status,
      provider: row.channel_provider,
    },
    lastMessage:
      row.last_message_created_at !== null
        ? {
            body: row.last_message_body ?? '',
            senderType: row.last_message_sender_type ?? 'SYSTEM',
            messageType: row.last_message_type ?? 'TEXT',
            isInternalNote: row.last_message_internal ?? false,
            createdAt: new Date(row.last_message_created_at),
          }
        : null,
    estimatedValue:
      row.estimated_value !== null && row.estimated_value !== undefined
        ? Number(row.estimated_value)
        : null,
  };
}

function mapDetail(row: ConversationRow): ConversationDetail {
  const summary = mapSummary(row);
  return {
    ...summary,
    lead:
      row.lead_id && row.lead_pipeline_id && row.stage_id
        ? {
            id: row.lead_id,
            pipelineId: row.lead_pipeline_id,
            stageId: row.stage_id,
            status: (row.lead_status as 'OPEN' | 'WON' | 'LOST') ?? 'OPEN',
            estimatedValue: row.estimated_value !== null ? Number(row.estimated_value) : 0,
            lossReason: row.loss_reason,
            assignedUserId: row.assigned_user_id,
          }
        : null,
  };
}

function mapMessage(row: MessageRow): Message {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    brandId: row.brand_id,
    externalMessageId: row.external_message_id,
    senderType: row.sender_type,
    senderUserId: row.sender_user_id,
    senderName: row.sender_name,
    messageType: row.message_type,
    body: row.body,
    mediaUrl: row.media_url,
    isInternalNote: row.is_internal_note,
    status: row.status,
    createdAt: new Date(row.created_at),
  };
}

export class PostgresConversationRepository implements ConversationRepository {
  async listSummaries(brandIds: string[], filter: ConversationFilter = {}): Promise<ConversationSummary[]> {
    if (brandIds.length === 0) return [];
    const statuses = filter.statuses ?? ['OPEN', 'WAITING'];
    const params: unknown[] = [brandIds, statuses];
    let sql = `${CONVERSATION_SELECT}
      WHERE c.brand_id = ANY($1::uuid[])
        AND c.deleted_at IS NULL
        AND c.status = ANY($2::text[])`;
    if (filter.brandId) {
      params.push(filter.brandId);
      sql += ` AND c.brand_id = $${params.length}::uuid`;
    }
    sql += ` ORDER BY c.last_message_at DESC LIMIT 250`;
    const result = await query<ConversationRow>(sql, params);
    return result.rows.map(mapSummary);
  }

  async findDetailById(id: string): Promise<ConversationDetail | null> {
    const result = await query<ConversationRow>(
      `${CONVERSATION_SELECT} WHERE c.id = $1 AND c.deleted_at IS NULL LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapDetail(result.rows[0]) : null;
  }

  async findSummaryById(id: string): Promise<ConversationSummary | null> {
    const result = await query<ConversationRow>(
      `${CONVERSATION_SELECT} WHERE c.id = $1 AND c.deleted_at IS NULL LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapSummary(result.rows[0]) : null;
  }

  async listMessages(conversationId: string, brandId: string): Promise<Message[]> {
    const result = await query<MessageRow>(
      `${MESSAGE_SELECT}
       WHERE m.conversation_id = $1 AND m.brand_id = $2
       ORDER BY m.created_at ASC, m.id ASC`,
      [conversationId, brandId],
    );
    return result.rows.map(mapMessage);
  }

  async findMessageByExternalId(brandId: string, externalMessageId: string): Promise<Message | null> {
    const result = await query<MessageRow>(
      `${MESSAGE_SELECT} WHERE m.brand_id = $1 AND m.external_message_id = $2 LIMIT 1`,
      [brandId, externalMessageId],
    );
    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async createMessage(input: CreateMessageInput): Promise<Message> {
    const result = await query<MessageRow>(
      `WITH inserted AS (
         INSERT INTO messages (
           conversation_id, brand_id, external_message_id, sender_type, sender_user_id,
           message_type, body, media_url, is_internal_note, status, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11, NOW()))
         RETURNING *
       )
       SELECT i.id, i.conversation_id, i.brand_id, i.external_message_id, i.sender_type,
              i.sender_user_id, u.name AS sender_name, i.message_type, i.body, i.media_url,
              i.is_internal_note, i.status, i.created_at
       FROM inserted i
       LEFT JOIN users u ON u.id = i.sender_user_id`,
      [
        input.conversationId,
        input.brandId,
        input.externalMessageId,
        input.senderType,
        input.senderUserId,
        input.messageType,
        input.body,
        input.mediaUrl,
        input.isInternalNote,
        input.status,
        input.createdAt ?? null,
      ],
    );
    return mapMessage(result.rows[0]);
  }

  async updateConversation(
    id: string,
    brandId: string,
    patch: ConversationPatch,
  ): Promise<ConversationSummary | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let index = 1;

    if (patch.assignedUserId !== undefined) {
      sets.push(`assigned_user_id = $${index++}`);
      params.push(patch.assignedUserId);
    }
    if (patch.status !== undefined) {
      sets.push(`status = $${index++}`);
      params.push(patch.status);
    }
    if (patch.aiMode !== undefined) {
      sets.push(`ai_mode = $${index++}`);
      params.push(patch.aiMode);
    }

    if (sets.length === 0) return this.findSummaryById(id);

    sets.push('updated_at = NOW()');
    params.push(id, brandId);
    const result = await query<{ id: string }>(
      `UPDATE conversations SET ${sets.join(', ')}
       WHERE id = $${index} AND brand_id = $${index + 1} AND deleted_at IS NULL
       RETURNING id`,
      params,
    );
    if (!result.rows[0]) return null;
    return this.findSummaryById(id);
  }

  async markRead(id: string, brandId: string): Promise<boolean> {
    const result = await query(
      `UPDATE conversations SET unread_count = 0, updated_at = NOW()
       WHERE id = $1 AND brand_id = $2 AND deleted_at IS NULL`,
      [id, brandId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async registerOutboundMessage(id: string, brandId: string, at: Date): Promise<void> {
    await query(
      `UPDATE conversations
       SET last_message_at = $3, unread_count = 0, updated_at = NOW()
       WHERE id = $1 AND brand_id = $2 AND deleted_at IS NULL`,
      [id, brandId, at],
    );
  }

  async incrementUnread(id: string, brandId: string, lastMessageAt: Date): Promise<void> {
    await query(
      `UPDATE conversations
       SET unread_count = unread_count + 1, last_message_at = $3, updated_at = NOW()
       WHERE id = $1 AND brand_id = $2 AND deleted_at IS NULL`,
      [id, brandId, lastMessageAt],
    );
  }

  async findOpenByContactAndChannel(contactId: string, channelId: string): Promise<ConversationSummary | null> {
    const result = await query<ConversationRow>(
      `${CONVERSATION_SELECT}
       WHERE c.contact_id = $1 AND c.channel_id = $2
         AND c.status <> 'CLOSED' AND c.deleted_at IS NULL
       ORDER BY c.last_message_at DESC
       LIMIT 1`,
      [contactId, channelId],
    );
    return result.rows[0] ? mapSummary(result.rows[0]) : null;
  }

  async createConversation(input: CreateConversationInput): Promise<ConversationSummary> {
    const result = await query<{ id: string }>(
      `INSERT INTO conversations (
         brand_id, channel_id, contact_id, lead_id, assigned_user_id, status, ai_mode, last_message_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        input.brandId,
        input.channelId,
        input.contactId,
        input.leadId,
        input.assignedUserId,
        input.status ?? 'OPEN',
        input.aiMode,
        input.lastMessageAt,
      ],
    );
    const summary = await this.findSummaryById(result.rows[0].id);
    if (!summary) throw new Error('Falha ao carregar conversa criada.');
    return summary;
  }

  async listQuickReplies(brandId: string): Promise<QuickReply[]> {
    const result = await query<{ id: string; shortcut: string; content: string }>(
      `SELECT id, shortcut, content FROM quick_replies WHERE brand_id = $1 ORDER BY shortcut ASC`,
      [brandId],
    );
    return result.rows;
  }
}
