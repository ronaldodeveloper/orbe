import type { BrandTheme } from './brand';
import type { Role } from './identity';
import type { Lead } from './crm';

export interface ReportFilters {
  brandIds: string[];
  brandId?: string;
  partnerUserId?: string;
}

export interface ReportTotals {
  leads: number;
  openLeads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRate: number;
  pipelineValue: number;
  openConversations: number;
  unreadMessages: number;
  messagesToday: number;
}

export interface ReportFunnelStage {
  stageId: string;
  name: string;
  color: string;
  count: number;
  value: number;
  isWon: boolean;
  isLost: boolean;
}

export interface ReportByBrand {
  brandId: string;
  name: string;
  slug: string;
  theme: BrandTheme;
  leads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRate: number;
  pipelineValue: number;
  openConversations: number;
  unreadMessages: number;
  firstResponseSeconds: number | null;
}

export interface ReportByAgent {
  userId: string | null;
  name: string;
  role: Role | 'UNASSIGNED';
  assignedLeads: number;
  wonLeads: number;
  openConversations: number;
  conversionRate: number;
}

export interface LossReasonCount {
  reason: string;
  count: number;
}

export interface VolumePoint {
  date: string;
  messages: number;
  leads: number;
}

export interface ReportSummary {
  totals: ReportTotals;
  firstResponseSeconds: number | null;
  funnel: ReportFunnelStage[];
  byBrand: ReportByBrand[];
  byAgent: ReportByAgent[];
  lossReasons: LossReasonCount[];
  volumeByDay: VolumePoint[];
}

export interface AuditLog {
  id: string;
  brandId: string | null;
  brandName: string | null;
  userId: string | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  payload: Record<string, unknown>;
  ip: string | null;
  createdAt: Date;
}

export interface PortalOverview {
  brand: { id: string; name: string; slug: string; theme: BrandTheme };
  metrics: {
    total: number;
    open: number;
    won: number;
    lost: number;
    conversionRate: number;
    pipelineValue: number;
  };
  leads: Lead[];
}
