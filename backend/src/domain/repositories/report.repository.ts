import type { AuditLog, ReportFilters, ReportSummary } from '../entities/reports';

export interface AuditFilter {
  brandIds: string[];
  brandId?: string;
  limit?: number;
}

export interface AuditRepository {
  record(input: {
    brandId?: string | null;
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    payload?: Record<string, unknown>;
    ip?: string | null;
  }): Promise<void>;
  list(filter: AuditFilter): Promise<AuditLog[]>;
}

export interface ReportRepository {
  getSummary(filters: ReportFilters): Promise<ReportSummary>;
}
