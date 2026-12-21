import type { AuditLog, ReportSummary } from '@/types';
import { apiFetch } from './api';

export const reportsService = {
  async summary(brandId?: string): Promise<ReportSummary> {
    const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : '';
    const payload = await apiFetch<{ report: ReportSummary }>(`/reports/summary${query}`);
    return payload.report;
  },

  async auditLogs(params: { brandId?: string; limit?: number } = {}): Promise<AuditLog[]> {
    const query = new URLSearchParams();
    if (params.brandId) query.set('brandId', params.brandId);
    if (params.limit) query.set('limit', String(params.limit));
    const suffix = query.toString() ? `?${query.toString()}` : '';
    const payload = await apiFetch<{ logs: AuditLog[] }>(`/audit-logs${suffix}`);
    return payload.logs;
  },
};
