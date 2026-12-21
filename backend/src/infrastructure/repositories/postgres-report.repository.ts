import { query } from '../database/postgres.pool';
import type {
  AuditFilter,
  AuditRepository,
  ReportRepository,
} from '../../domain/repositories/report.repository';
import type {
  AuditLog,
  ReportByAgent,
  ReportByBrand,
  ReportFilters,
  ReportSummary,
} from '../../domain/entities/reports';
import type { Role } from '../../domain/entities/identity';
import { normalizeTheme } from './mappers';

const round1 = (value: number): number => Math.round(value * 10) / 10;

const FIRST_RESPONSE_SUBQUERY = `
  SELECT ROUND(AVG(EXTRACT(EPOCH FROM (fr.created_at - fi.created_at))))::int AS avg_seconds
  FROM (
    SELECT brand_id, conversation_id, MIN(created_at) AS created_at
    FROM messages
    WHERE brand_id = ANY($1::uuid[]) AND sender_type = 'CONTACT' AND is_internal_note = FALSE
    GROUP BY brand_id, conversation_id
  ) fi
  JOIN LATERAL (
    SELECT MIN(m.created_at) AS created_at
    FROM messages m
    WHERE m.conversation_id = fi.conversation_id
      AND m.brand_id = fi.brand_id
      AND m.sender_type IN ('USER', 'AI')
      AND m.is_internal_note = FALSE
      AND m.created_at > fi.created_at
  ) fr ON TRUE
  WHERE fr.created_at IS NOT NULL
`;

const FIRST_RESPONSE_BY_BRAND_SUBQUERY = `
  SELECT fi.brand_id, ROUND(AVG(EXTRACT(EPOCH FROM (fr.created_at - fi.created_at))))::int AS avg_seconds
  FROM (
    SELECT brand_id, conversation_id, MIN(created_at) AS created_at
    FROM messages
    WHERE brand_id = ANY($1::uuid[]) AND sender_type = 'CONTACT' AND is_internal_note = FALSE
    GROUP BY brand_id, conversation_id
  ) fi
  JOIN LATERAL (
    SELECT MIN(m.created_at) AS created_at
    FROM messages m
    WHERE m.conversation_id = fi.conversation_id
      AND m.brand_id = fi.brand_id
      AND m.sender_type IN ('USER', 'AI')
      AND m.is_internal_note = FALSE
      AND m.created_at > fi.created_at
  ) fr ON TRUE
  WHERE fr.created_at IS NOT NULL
  GROUP BY fi.brand_id
`;

export class PostgresReportRepository implements ReportRepository {
  async getSummary(filters: ReportFilters): Promise<ReportSummary> {
    const brandIds = filters.brandId ? [filters.brandId] : filters.brandIds;
    if (brandIds.length === 0) {
      return {
        totals: {
          leads: 0,
          openLeads: 0,
          wonLeads: 0,
          lostLeads: 0,
          conversionRate: 0,
          pipelineValue: 0,
          openConversations: 0,
          unreadMessages: 0,
          messagesToday: 0,
        },
        firstResponseSeconds: null,
        funnel: [],
        byBrand: [],
        byAgent: [],
        lossReasons: [],
        volumeByDay: [],
      };
    }

    const [
      leadsAgg,
      conversationsAgg,
      messagesTodayAgg,
      firstResponseAgg,
      funnelAgg,
      brandAgg,
      conversationsByBrandAgg,
      firstResponseByBrandAgg,
      agentsAgg,
      agentsConversationsAgg,
      lossReasonsAgg,
      volumeAgg,
    ] = await Promise.all([
      query<{
        leads: number;
        open_leads: number;
        won_leads: number;
        lost_leads: number;
        pipeline_value: string;
      }>(
        `SELECT COUNT(*)::int AS leads,
                COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open_leads,
                COUNT(*) FILTER (WHERE status = 'WON')::int AS won_leads,
                COUNT(*) FILTER (WHERE status = 'LOST')::int AS lost_leads,
                COALESCE(SUM(estimated_value) FILTER (WHERE status = 'OPEN'), 0) AS pipeline_value
         FROM leads WHERE brand_id = ANY($1::uuid[]) AND deleted_at IS NULL`,
        [brandIds],
      ),
      query<{ open_conversations: number; unread_messages: number }>(
        `SELECT COUNT(*) FILTER (WHERE status <> 'CLOSED')::int AS open_conversations,
                COALESCE(SUM(unread_count) FILTER (WHERE status <> 'CLOSED'), 0)::int AS unread_messages
         FROM conversations WHERE brand_id = ANY($1::uuid[]) AND deleted_at IS NULL`,
        [brandIds],
      ),
      query<{ messages_today: number }>(
        `SELECT COUNT(*)::int AS messages_today
         FROM messages
         WHERE brand_id = ANY($1::uuid[]) AND created_at >= date_trunc('day', NOW())`,
        [brandIds],
      ),
      query<{ avg_seconds: number | null }>(FIRST_RESPONSE_SUBQUERY, [brandIds]),
      query<{
        stage_id: string;
        name: string;
        color: string;
        is_won: boolean;
        is_lost: boolean;
        count: number;
        value: string;
      }>(
        `SELECT s.id AS stage_id, s.name, s.color, s.is_won, s.is_lost,
                COUNT(l.id)::int AS count, COALESCE(SUM(l.estimated_value), 0) AS value
         FROM pipeline_stages s
         LEFT JOIN leads l ON l.stage_id = s.id AND l.brand_id = s.brand_id AND l.deleted_at IS NULL
         WHERE s.brand_id = ANY($1::uuid[])
         GROUP BY s.id
         ORDER BY s.position ASC, s.name ASC`,
        [brandIds],
      ),
      query<{
        brand_id: string;
        name: string;
        slug: string;
        theme_config: unknown;
        leads: number;
        won_leads: number;
        lost_leads: number;
        pipeline_value: string;
      }>(
        `SELECT b.id AS brand_id, b.name, b.slug, b.theme_config,
                COUNT(l.id)::int AS leads,
                COUNT(l.id) FILTER (WHERE l.status = 'WON')::int AS won_leads,
                COUNT(l.id) FILTER (WHERE l.status = 'LOST')::int AS lost_leads,
                COALESCE(SUM(l.estimated_value) FILTER (WHERE l.status = 'OPEN'), 0) AS pipeline_value
         FROM brands b
         LEFT JOIN leads l ON l.brand_id = b.id AND l.deleted_at IS NULL
         WHERE b.id = ANY($1::uuid[])
         GROUP BY b.id
         ORDER BY b.created_at ASC`,
        [brandIds],
      ),
      query<{ brand_id: string; open_conversations: number; unread_messages: number }>(
        `SELECT brand_id, COUNT(*) FILTER (WHERE status <> 'CLOSED')::int AS open_conversations,
                COALESCE(SUM(unread_count) FILTER (WHERE status <> 'CLOSED'), 0)::int AS unread_messages
         FROM conversations
         WHERE brand_id = ANY($1::uuid[]) AND deleted_at IS NULL
         GROUP BY brand_id`,
        [brandIds],
      ),
      query<{ brand_id: string; avg_seconds: number | null }>(FIRST_RESPONSE_BY_BRAND_SUBQUERY, [brandIds]),
      query<{
        user_id: string | null;
        name: string;
        role: string;
        assigned_leads: number;
        won_leads: number;
      }>(
        `SELECT l.assigned_user_id AS user_id, COALESCE(u.name, 'Sem responsável') AS name,
                COALESCE(u.role, 'UNASSIGNED') AS role,
                COUNT(*)::int AS assigned_leads,
                COUNT(*) FILTER (WHERE l.status = 'WON')::int AS won_leads
         FROM leads l
         LEFT JOIN users u ON u.id = l.assigned_user_id
         WHERE l.brand_id = ANY($1::uuid[]) AND l.deleted_at IS NULL
         GROUP BY l.assigned_user_id, u.name, u.role
         ORDER BY assigned_leads DESC`,
        [brandIds],
      ),
      query<{ user_id: string | null; open_conversations: number }>(
        `SELECT assigned_user_id AS user_id, COUNT(*)::int AS open_conversations
         FROM conversations
         WHERE brand_id = ANY($1::uuid[]) AND deleted_at IS NULL AND status <> 'CLOSED'
         GROUP BY assigned_user_id`,
        [brandIds],
      ),
      query<{ reason: string; count: number }>(
        `SELECT COALESCE(NULLIF(TRIM(loss_reason), ''), 'Não informado') AS reason, COUNT(*)::int AS count
         FROM leads
         WHERE brand_id = ANY($1::uuid[]) AND deleted_at IS NULL AND status = 'LOST'
         GROUP BY 1
         ORDER BY count DESC, reason ASC
         LIMIT 8`,
        [brandIds],
      ),
      query<{ date: string; messages: number; leads: number }>(
        `WITH days AS (
           SELECT generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day')::date AS day
         )
         SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
                COALESCE((SELECT COUNT(*)::int FROM messages m
                          WHERE m.brand_id = ANY($1::uuid[])
                            AND m.created_at >= d.day AND m.created_at < d.day + INTERVAL '1 day'), 0) AS messages,
                COALESCE((SELECT COUNT(*)::int FROM leads l
                          WHERE l.brand_id = ANY($1::uuid[]) AND l.deleted_at IS NULL
                            AND l.created_at >= d.day AND l.created_at < d.day + INTERVAL '1 day'), 0) AS leads
         FROM days d
         ORDER BY d.day ASC`,
        [brandIds],
      ),
    ]);

    const leadAgg = leadsAgg.rows[0];
    const convAgg = conversationsAgg.rows[0];
    const decided = leadAgg.won_leads + leadAgg.lost_leads;

    const conversationsByBrand = new Map(
      conversationsByBrandAgg.rows.map((row) => [row.brand_id, row]),
    );
    const firstResponseByBrand = new Map(
      firstResponseByBrandAgg.rows.map((row) => [row.brand_id, row.avg_seconds]),
    );

    const byBrand: ReportByBrand[] = brandAgg.rows.map((row) => {
      const decidedBrand = row.won_leads + row.lost_leads;
      const conv = conversationsByBrand.get(row.brand_id);
      return {
        brandId: row.brand_id,
        name: row.name,
        slug: row.slug,
        theme: normalizeTheme(row.theme_config),
        leads: row.leads,
        wonLeads: row.won_leads,
        lostLeads: row.lost_leads,
        conversionRate: decidedBrand > 0 ? round1((row.won_leads / decidedBrand) * 100) : 0,
        pipelineValue: Number(row.pipeline_value),
        openConversations: conv?.open_conversations ?? 0,
        unreadMessages: conv?.unread_messages ?? 0,
        firstResponseSeconds: firstResponseByBrand.get(row.brand_id) ?? null,
      };
    });

    const agentConversations = new Map(
      agentsConversationsAgg.rows.map((row) => [row.user_id ?? 'unassigned', row.open_conversations]),
    );

    const byAgent: ReportByAgent[] = agentsAgg.rows.map((row) => ({
      userId: row.user_id,
      name: row.name,
      role: (row.role === 'UNASSIGNED' ? 'UNASSIGNED' : (row.role as Role)),
      assignedLeads: row.assigned_leads,
      wonLeads: row.won_leads,
      openConversations: agentConversations.get(row.user_id ?? 'unassigned') ?? 0,
      conversionRate: row.assigned_leads > 0 ? round1((row.won_leads / row.assigned_leads) * 100) : 0,
    }));

    return {
      totals: {
        leads: leadAgg.leads,
        openLeads: leadAgg.open_leads,
        wonLeads: leadAgg.won_leads,
        lostLeads: leadAgg.lost_leads,
        conversionRate: decided > 0 ? round1((leadAgg.won_leads / decided) * 100) : 0,
        pipelineValue: Number(leadAgg.pipeline_value),
        openConversations: convAgg.open_conversations,
        unreadMessages: convAgg.unread_messages,
        messagesToday: messagesTodayAgg.rows[0].messages_today,
      },
      firstResponseSeconds: firstResponseAgg.rows[0]?.avg_seconds ?? null,
      funnel: funnelAgg.rows.map((row) => ({
        stageId: row.stage_id,
        name: row.name,
        color: row.color,
        count: row.count,
        value: Number(row.value),
        isWon: row.is_won,
        isLost: row.is_lost,
      })),
      byBrand,
      byAgent,
      lossReasons: lossReasonsAgg.rows,
      volumeByDay: volumeAgg.rows,
    };
  }
}

export class PostgresAuditRepository implements AuditRepository {
  async record(input: {
    brandId?: string | null;
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    payload?: Record<string, unknown>;
    ip?: string | null;
  }): Promise<void> {
    await query(
      `INSERT INTO audit_logs (brand_id, user_id, action, entity_type, entity_id, payload, ip)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        input.brandId ?? null,
        input.userId ?? null,
        input.action,
        input.entityType,
        input.entityId ?? null,
        JSON.stringify(input.payload ?? {}),
        input.ip ?? null,
      ],
    );
  }

  async list(filter: AuditFilter): Promise<AuditLog[]> {
    const params: unknown[] = [filter.brandIds];
    let sql = `
      SELECT a.id, a.brand_id, b.name AS brand_name, a.user_id, u.name AS user_name,
             a.action, a.entity_type, a.entity_id, a.payload, a.ip, a.created_at
      FROM audit_logs a
      LEFT JOIN brands b ON b.id = a.brand_id
      LEFT JOIN users u ON u.id = a.user_id
      WHERE (a.brand_id = ANY($1::uuid[]) OR a.brand_id IS NULL)
    `;
    if (filter.brandId) {
      params.push(filter.brandId);
      sql += ` AND a.brand_id = $${params.length}::uuid`;
    }
    params.push(filter.limit ?? 60);
    sql += ` ORDER BY a.created_at DESC LIMIT $${params.length}`;
    const result = await query<{
      id: string;
      brand_id: string | null;
      brand_name: string | null;
      user_id: string | null;
      user_name: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      payload: Record<string, unknown> | null;
      ip: string | null;
      created_at: Date;
    }>(sql, params);

    return result.rows.map((row) => ({
      id: row.id,
      brandId: row.brand_id,
      brandName: row.brand_name,
      userId: row.user_id,
      userName: row.user_name,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      payload: row.payload ?? {},
      ip: row.ip,
      createdAt: new Date(row.created_at),
    }));
  }
}
