'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CircleDollarSign,
  Clock,
  FileClock,
  Flag,
  Inbox,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  Trophy,
  UserRound,
} from 'lucide-react';
import { BrandTabs } from '@/components/ui/brand-tabs';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle } from '@/lib/brand';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatPercent,
  formatRelative,
} from '@/lib/format';
import { ROLE_LABEL, auditActionMeta } from '@/lib/labels';
import { canViewAudit } from '@/lib/permissions';
import { getErrorMessage } from '@/services/api';
import { reportsService } from '@/services/reports.service';
import type { AuditLog, Brand, ReportSummary } from '@/types';

function parseDayKey(value: string): Date {
  const [year, month, day] = value.split('-').map((part) => Number(part));
  if (!year || !month || !day) return new Date(value);
  return new Date(year, month - 1, day, 12, 0, 0);
}

function dayLabel(value: string): { weekday: string; dayMonth: string } {
  const date = parseDayKey(value);
  if (Number.isNaN(date.getTime())) return { weekday: '—', dayMonth: value };
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(date).replace('.', '');
  const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(date);
  return { weekday, dayMonth };
}

function isTodayKey(value: string): boolean {
  const date = parseDayKey(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
  );
}

interface FunnelRow {
  key: string;
  name: string;
  color: string;
  count: number;
  value: number;
  isWon: boolean;
  isLost: boolean;
}

export default function ReportsPage() {
  const { user, brands } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const showAudit = canViewAudit(user?.role);

  const [slugParam, setSlugParam] = useState<string | null>(null);
  const [paramsLoaded, setParamsLoaded] = useState(false);

  const [report, setReport] = useState<ReportSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const loadedOnce = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSlugParam(params.get('brand'));
    setParamsLoaded(true);
  }, []);

  const selectedBrand = useMemo<Brand | null>(() => {
    if (!slugParam) return null;
    return brands.find((brand) => brand.slug === slugParam) ?? null;
  }, [brands, slugParam]);

  const brandId = selectedBrand?.id;
  const waitingBrandResolution = Boolean(slugParam) && brands.length === 0;

  const loadReport = useCallback(
    async (mode: 'initial' | 'silent' | 'manual', targetBrandId?: string) => {
      if (!paramsLoaded || waitingBrandResolution) return;
      const seq = ++requestSeq.current;
      if (mode === 'initial' && !loadedOnce.current) setLoading(true);
      if (mode === 'manual') setRefreshing(true);

      const auditPromise = showAudit
        ? reportsService.auditLogs({ brandId: targetBrandId, limit: 40 }).catch(() => null)
        : Promise.resolve(null);

      try {
        const [summary, logs] = await Promise.all([reportsService.summary(targetBrandId), auditPromise]);
        if (seq !== requestSeq.current) return;
        setReport(summary);
        if (logs) setAuditLogs(logs);
        setError(null);
        loadedOnce.current = true;
        if (mode === 'manual') toast.info('Relatórios atualizados', 'Os indicadores foram recalculados agora.');
      } catch (loadError) {
        if (seq !== requestSeq.current) return;
        const message = getErrorMessage(loadError, 'Não foi possível carregar os relatórios agora.');
        if (mode === 'initial' && !loadedOnce.current) setError(message);
        else toast.error('Não foi possível atualizar os relatórios', message);
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setRefreshing(false);
          setAuditLoading(false);
        }
      }
    },
    [paramsLoaded, waitingBrandResolution, showAudit, toast],
  );

  useEffect(() => {
    if (showAudit) setAuditLoading(true);
    void loadReport(loadedOnce.current ? 'silent' : 'initial', brandId);
  }, [brandId, showAudit, loadReport]);

  const changeBrand = (value: string | 'all', brand: Brand | null) => {
    const slug = brand?.slug ?? null;
    setSlugParam(slug);
    if (slug) router.replace(`/reports?brand=${slug}`, { scroll: false });
    else router.replace('/reports', { scroll: false });
  };

  // ── Dados derivados ────────────────────────────────────────────────────────
  const funnel = useMemo<FunnelRow[]>(() => {
    if (!report) return [];
    // No consolidado, cada marca tem seu próprio pipeline: agrupa etapas de mesmo nome.
    if (selectedBrand) {
      return report.funnel.map((stage) => ({
        key: stage.stageId,
        name: stage.name,
        color: stage.color,
        count: stage.count,
        value: stage.value,
        isWon: stage.isWon,
        isLost: stage.isLost,
      }));
    }
    const grouped = new Map<string, FunnelRow>();
    for (const stage of report.funnel) {
      const key = `${stage.name}::${stage.isWon ? 'w' : stage.isLost ? 'l' : 'o'}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += stage.count;
        existing.value += stage.value;
      } else {
        grouped.set(key, {
          key,
          name: stage.name,
          color: stage.color,
          count: stage.count,
          value: stage.value,
          isWon: stage.isWon,
          isLost: stage.isLost,
        });
      }
    }
    return [...grouped.values()];
  }, [report, selectedBrand]);

  const funnelMax = useMemo(() => Math.max(1, ...funnel.map((stage) => stage.count)), [funnel]);

  const volume = useMemo(() => {
    const days = report?.volumeByDay ?? [];
    const max = Math.max(1, ...days.map((day) => Math.max(day.messages, day.leads)));
    const totalMessages = days.reduce((sum, day) => sum + day.messages, 0);
    const totalLeads = days.reduce((sum, day) => sum + day.leads, 0);
    return { days, max, totalMessages, totalLeads };
  }, [report]);

  const lossMax = useMemo(() => Math.max(1, ...(report?.lossReasons ?? []).map((item) => item.count)), [report]);
  const lossTotal = useMemo(
    () => (report?.lossReasons ?? []).reduce((sum, item) => sum + item.count, 0),
    [report],
  );
  const agentMax = useMemo(() => Math.max(1, ...(report?.byAgent ?? []).map((agent) => agent.assignedLeads)), [report]);

  if (!paramsLoaded) {
    return (
      <div className="page">
        <PageLoader label="Preparando os relatórios…" />
      </div>
    );
  }

  const totals = report?.totals;

  return (
    <div className="page reports-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <BarChart3 size={13} aria-hidden="true" />
            Inteligência comercial
          </p>
          <h1 className="page-header__title">
            Decisões guiadas por <em>dados</em>.
          </h1>
          <p className="page-header__description">
            Visão {selectedBrand ? `da marca ${selectedBrand.name}` : 'consolidada das marcas que você acessa'}: funil, conversão,
            tempo de primeira resposta, volume dos últimos 7 dias, desempenho por atendente e motivos de perda.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void loadReport('manual', brandId)}
            disabled={refreshing || loading || waitingBrandResolution}
          >
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
            {refreshing ? 'Calculando…' : 'Atualizar indicadores'}
          </button>
        </div>
      </header>

      <div className="reports-toolbar">
        <BrandTabs
          brands={brands}
          value={selectedBrand?.id ?? 'all'}
          onChange={changeBrand}
          includeAll
          allLabel="Consolidado"
          ariaLabel="Filtrar relatórios por marca"
        />
        {report ? (
          <span className="reports-toolbar__scope">
            <Activity size={13} aria-hidden="true" />
            {selectedBrand
              ? `Escopo: ${selectedBrand.name}`
              : `Escopo: ${report.byBrand.length} ${report.byBrand.length === 1 ? 'marca' : 'marcas'} · ${formatNumber(totals?.leads ?? 0)} leads`}
          </span>
        ) : null}
      </div>

      {loading && !report ? (
        <div className="card contacts-state">
          <PageLoader label="Calculando indicadores…" />
        </div>
      ) : error && !report ? (
        <div className="card contacts-state">
          <ErrorState
            title="Não foi possível carregar os relatórios"
            description={error}
            onRetry={() => void loadReport('initial', brandId)}
          />
        </div>
      ) : report && totals ? (
        <>
          <section className="report-kpis" aria-label="Indicadores principais">
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon">
                <Target size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">Leads no funil</p>
                <p className="kpi-card__value">{formatNumber(totals.leads)}</p>
                <p className="kpi-card__hint">
                  {totals.openLeads} em aberto · {totals.wonLeads} ganhos · {totals.lostLeads} perdidos
                </p>
              </div>
            </article>
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon kpi-card__icon--success">
                <CircleDollarSign size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">Valor em pipeline</p>
                <p className="kpi-card__value">{formatCompactCurrency(totals.pipelineValue)}</p>
                <p className="kpi-card__hint" title={formatCurrency(totals.pipelineValue, true)}>
                  Em negociação nos leads abertos
                </p>
              </div>
            </article>
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon kpi-card__icon--info">
                <TrendingUp size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">Conversão</p>
                <p className="kpi-card__value">{formatPercent(totals.conversionRate)}</p>
                <p className="kpi-card__hint">Ganhos sobre leads encerrados (ganhos + perdidos)</p>
              </div>
            </article>
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon kpi-card__icon--brand">
                <Inbox size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">Conversas abertas</p>
                <p className="kpi-card__value">{formatNumber(totals.openConversations)}</p>
                <p className="kpi-card__hint">
                  {totals.unreadMessages} {totals.unreadMessages === 1 ? 'mensagem não lida' : 'mensagens não lidas'}
                </p>
              </div>
            </article>
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon">
                <MessageSquareText size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">Mensagens hoje</p>
                <p className="kpi-card__value">{formatNumber(totals.messagesToday)}</p>
                <p className="kpi-card__hint">Enviadas e recebidas nas marcas do escopo</p>
              </div>
            </article>
            <article className="kpi-card report-kpi">
              <span className="kpi-card__icon kpi-card__icon--info">
                <Clock size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="kpi-card__label">1ª resposta</p>
                <p className="kpi-card__value">{report.firstResponseSeconds === null ? '—' : formatDuration(report.firstResponseSeconds)}</p>
                <p className="kpi-card__hint">Tempo médio até a primeira resposta humana</p>
              </div>
            </article>
          </section>

          <div className="report-grid">
            <section className="card report-card report-card--funnel" aria-labelledby="report-funnel-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Funil</p>
                  <h2 className="report-card__title" id="report-funnel-title">
                    Distribuição dos leads por etapa
                  </h2>
                </div>
                <span className="report-card__meta">{selectedBrand ? selectedBrand.name : 'Consolidado por etapa'}</span>
              </header>
              {funnel.length === 0 ? (
                <EmptyState icon={Target} title="Sem etapas para exibir" description="Cadastre um funil para a marca para acompanhar a distribuição." />
              ) : (
                <ul className="funnel-bars">
                  {funnel.map((stage) => (
                    <li key={stage.key} className="funnel-bar">
                      <div className="funnel-bar__head">
                        <span className="funnel-bar__name">
                          <span className="funnel-bar__dot" style={{ background: stage.color }} aria-hidden="true" />
                          {stage.name}
                          {stage.isWon ? <span className="badge badge--success">Ganho</span> : null}
                          {stage.isLost ? <span className="badge badge--danger">Perda</span> : null}
                        </span>
                        <span className="funnel-bar__numbers">
                          <strong>{stage.count}</strong>
                          <span>{stage.value > 0 ? formatCompactCurrency(stage.value) : '—'}</span>
                        </span>
                      </div>
                      <div className="funnel-bar__track" role="presentation">
                        <span
                          className="funnel-bar__fill"
                          style={{
                            width: `${Math.max(stage.count > 0 ? 4 : 0, (stage.count / funnelMax) * 100)}%`,
                            background: `linear-gradient(90deg, ${stage.color}, color-mix(in srgb, ${stage.color} 62%, transparent))`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <footer className="report-card__foot">
                <span>{formatNumber(totals.leads)} leads distribuídos no total</span>
                <span title={formatCurrency(totals.pipelineValue, true)}>{formatCompactCurrency(totals.pipelineValue)} em aberto</span>
              </footer>
            </section>

            <section className="card report-card report-card--volume" aria-labelledby="report-volume-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Últimos 7 dias</p>
                  <h2 className="report-card__title" id="report-volume-title">
                    Volume de mensagens e novos leads
                  </h2>
                </div>
                <div className="report-legend" aria-hidden="true">
                  <span className="report-legend__item">
                    <span className="report-legend__swatch report-legend__swatch--messages" />
                    Mensagens
                  </span>
                  <span className="report-legend__item">
                    <span className="report-legend__swatch report-legend__swatch--leads" />
                    Novos leads
                  </span>
                </div>
              </header>
              {volume.days.length === 0 ? (
                <EmptyState icon={BarChart3} title="Sem volume registrado" description="As mensagens e novos leads dos últimos dias aparecem aqui." />
              ) : (
                <>
                  <div className="volume-chart" role="img" aria-label={`Mensagens por dia: ${volume.days.map((day) => `${dayLabel(day.date).dayMonth}: ${day.messages}`).join('; ')}`}>
                    {volume.days.map((day) => {
                      const label = dayLabel(day.date);
                      const today = isTodayKey(day.date);
                      return (
                        <div key={day.date} className={`volume-col ${today ? 'is-today' : ''}`.trim()}>
                          <div
                            className="volume-col__bars"
                            title={`${label.weekday}, ${label.dayMonth} · ${day.messages} mensagens · ${day.leads} novos leads`}
                          >
                            <div className="volume-col__series volume-col__series--messages">
                              <span
                                className="volume-col__value"
                                style={{ opacity: day.messages > 60 ? 1 : 0.85 }}
                              >
                                {day.messages > 0 ? day.messages : ''}
                              </span>
                              <span
                                className="volume-col__bar volume-col__bar--messages"
                                style={{ height: `${Math.max(day.messages > 0 ? 4 : 0, (day.messages / volume.max) * 100)}%` }}
                              />
                            </div>
                            <div className="volume-col__series volume-col__series--leads">
                              <span
                                className="volume-col__bar volume-col__bar--leads"
                                style={{ height: `${Math.max(day.leads > 0 ? 5 : 0, (day.leads / volume.max) * 100)}%` }}
                              />
                            </div>
                          </div>
                          <span className="volume-col__day">{today ? 'Hoje' : label.weekday}</span>
                          <span className="volume-col__date">{label.dayMonth}</span>
                        </div>
                      );
                    })}
                  </div>
                  <footer className="report-card__foot">
                    <span>{formatNumber(volume.totalMessages)} mensagens nos últimos 7 dias</span>
                    <span>{formatNumber(volume.totalLeads)} novos leads no período</span>
                  </footer>
                </>
              )}
            </section>

            <section className="card report-card report-card--brands" aria-labelledby="report-brands-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Por marca</p>
                  <h2 className="report-card__title" id="report-brands-title">
                    Comparativo entre marcas
                  </h2>
                </div>
              </header>
              {report.byBrand.length === 0 ? (
                <EmptyState icon={BarChart3} title="Nenhuma marca no escopo" description="Seu perfil não tem marcas com dados para exibir." />
              ) : (
                <div className="report-table-scroll">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th scope="col">Marca</th>
                        <th scope="col" className="report-table__num">Leads</th>
                        <th scope="col" className="report-table__num">Ganhos</th>
                        <th scope="col" className="report-table__num">Conversão</th>
                        <th scope="col" className="report-table__num">Pipeline</th>
                        <th scope="col" className="report-table__num">Conversas</th>
                        <th scope="col" className="report-table__num">1ª resposta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byBrand.map((brand) => (
                        <tr key={brand.brandId} className={selectedBrand?.id === brand.brandId ? 'is-selected' : undefined}>
                          <td>
                            <span className="brand-pill" style={brandAccentStyle(brand.theme.primary)}>
                              <span className="brand-pill__dot" aria-hidden="true" />
                              {brand.name}
                            </span>
                          </td>
                          <td className="report-table__num">
                            <strong>{brand.leads}</strong>
                            <small>
                              {brand.wonLeads} ganhos · {brand.lostLeads} perdas
                            </small>
                          </td>
                          <td className="report-table__num">
                            <span className="report-table__won">
                              <Trophy size={12} aria-hidden="true" />
                              {brand.wonLeads}
                            </span>
                          </td>
                          <td className="report-table__num">{formatPercent(brand.conversionRate)}</td>
                          <td className="report-table__num mono" title={formatCurrency(brand.pipelineValue, true)}>
                            {formatCompactCurrency(brand.pipelineValue)}
                          </td>
                          <td className="report-table__num">
                            {brand.openConversations}
                            <small>
                              {brand.unreadMessages} não {brand.unreadMessages === 1 ? 'lida' : 'lidas'}
                            </small>
                          </td>
                          <td className="report-table__num">
                            {brand.firstResponseSeconds === null ? '—' : formatDuration(brand.firstResponseSeconds)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card report-card report-card--agents" aria-labelledby="report-agents-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Time</p>
                  <h2 className="report-card__title" id="report-agents-title">
                    Desempenho por atendente
                  </h2>
                </div>
                <span className="report-card__meta">{report.byAgent.length} {report.byAgent.length === 1 ? 'responsável' : 'responsáveis'}</span>
              </header>
              {report.byAgent.length === 0 ? (
                <EmptyState icon={UserRound} title="Nenhum lead atribuído" description="Quando os leads forem distribuídos para o time, o desempenho aparece aqui." />
              ) : (
                <ul className="agent-list">
                  {report.byAgent.map((agent) => {
                    const unassigned = agent.userId === null || agent.role === 'UNASSIGNED';
                    const roleLabel = unassigned || agent.role === 'UNASSIGNED' ? 'Fila geral' : ROLE_LABEL[agent.role];
                    return (
                      <li key={agent.userId ?? 'unassigned'} className={`agent-row ${unassigned ? 'is-unassigned' : ''}`.trim()}>
                        <div className="agent-row__ident">
                          {unassigned ? (
                            <span className="agent-row__queue" aria-hidden="true">
                              <UserRound size={14} />
                            </span>
                          ) : (
                            <Avatar name={agent.name} size="sm" tone="neutral" />
                          )}
                          <div className="agent-row__text">
                            <strong>{agent.name}</strong>
                            <small>{roleLabel}</small>
                          </div>
                        </div>
                        <div className="agent-row__bar" aria-hidden="true">
                          <span style={{ width: `${Math.max(agent.assignedLeads > 0 ? 4 : 0, (agent.assignedLeads / agentMax) * 100)}%` }} />
                        </div>
                        <dl className="agent-row__stats">
                          <div>
                            <dt>Leads</dt>
                            <dd>{agent.assignedLeads}</dd>
                          </div>
                          <div>
                            <dt>Ganhos</dt>
                            <dd>{agent.wonLeads}</dd>
                          </div>
                          <div>
                            <dt>Conversão</dt>
                            <dd>{formatPercent(agent.conversionRate)}</dd>
                          </div>
                          <div>
                            <dt>Abertas</dt>
                            <dd>{agent.openConversations}</dd>
                          </div>
                        </dl>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card report-card report-card--loss" aria-labelledby="report-loss-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Aprendizado</p>
                  <h2 className="report-card__title" id="report-loss-title">
                    Motivos de perda
                  </h2>
                </div>
                <span className="report-card__meta">
                  {lossTotal} {lossTotal === 1 ? 'lead perdido' : 'leads perdidos'}
                </span>
              </header>
              {report.lossReasons.length === 0 ? (
                <EmptyState
                  icon={Flag}
                  title="Nenhuma perda registrada"
                  description="Quando um lead for movido para uma etapa de perda, o motivo informado aparece aqui."
                />
              ) : (
                <ul className="loss-list">
                  {report.lossReasons.map((item, index) => {
                    const share = lossTotal > 0 ? (item.count / lossTotal) * 100 : 0;
                    return (
                      <li key={item.reason} className="loss-row">
                        <div className="loss-row__head">
                          <span className="loss-row__rank" aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <p className="loss-row__reason">{item.reason}</p>
                          <span className="loss-row__count">
                            {item.count} · {formatPercent(share)}
                          </span>
                        </div>
                        <div className="loss-row__track" aria-hidden="true">
                          <span style={{ width: `${Math.max(4, (item.count / lossMax) * 100)}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {showAudit ? (
            <section className="card report-card report-card--audit" aria-labelledby="report-audit-title">
              <header className="report-card__head">
                <div>
                  <p className="kicker">Governança</p>
                  <h2 className="report-card__title" id="report-audit-title">
                    Trilha de auditoria
                  </h2>
                </div>
                <span className="report-card__meta report-card__meta--secure">
                  <ShieldCheck size={13} aria-hidden="true" />
                  Registro imutável · últimos {auditLogs.length || 40} eventos
                </span>
              </header>

              {auditLoading && auditLogs.length === 0 ? (
                <div className="report-audit-loading">
                  <Loader2 size={16} className="is-spinning" aria-hidden="true" />
                  Carregando eventos…
                </div>
              ) : auditLogs.length === 0 ? (
                <EmptyState
                  icon={FileClock}
                  title="Nenhum evento de auditoria"
                  description="Login, envio de mensagens, mudanças de etapa, configuração de IA e status de canais geram registros aqui."
                />
              ) : (
                <div className="report-table-scroll">
                  <table className="report-table audit-table">
                    <thead>
                      <tr>
                        <th scope="col">Evento</th>
                        <th scope="col">Usuário</th>
                        <th scope="col">Marca</th>
                        <th scope="col">Entidade</th>
                        <th scope="col">Quando</th>
                        <th scope="col" className="report-table__hide-sm">IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => {
                        const meta = auditActionMeta(log.action);
                        const payloadKeys = Object.keys(log.payload ?? {});
                        return (
                          <tr key={log.id}>
                            <td>
                              <span className={`badge badge--${meta.tone}`}>{meta.label}</span>
                              {payloadKeys.length > 0 ? (
                                <small className="audit-table__payload" title={payloadKeys.map((key) => `${key}: ${String(log.payload[key])}`).join(' · ')}>
                                  {payloadKeys
                                    .slice(0, 2)
                                    .map((key) => `${key}: ${String(log.payload[key])}`)
                                    .join(' · ')}
                                </small>
                              ) : null}
                            </td>
                            <td>{log.userName ?? <span className="faint">Sistema</span>}</td>
                            <td>{log.brandName ?? <span className="faint">Global</span>}</td>
                            <td>
                              <span className="audit-table__entity">{log.entityType}</span>
                            </td>
                            <td>
                              <span title={formatDateTime(log.createdAt)}>{formatRelative(log.createdAt)}</span>
                            </td>
                            <td className="report-table__hide-sm mono audit-table__ip">{log.ip ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </>
      ) : (
        <div className="card contacts-state">
          <EmptyState
            icon={AlertTriangle}
            title="Nenhum dado disponível"
            description="Não há indicadores para o escopo selecionado. Tente atualizar ou escolher outra marca."
            action={
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void loadReport('manual', brandId)}>
                Tentar novamente
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}
