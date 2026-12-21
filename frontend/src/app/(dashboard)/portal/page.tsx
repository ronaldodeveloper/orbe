'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CircleDollarSign,
  Handshake,
  Inbox,
  Loader2,
  Lock,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, FullScreenLoader, PageLoader } from '@/components/ui/feedback';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';
import { useToast } from '@/hooks/use-toast';
import { brandStyle } from '@/lib/brand';
import {
  firstName,
  formatCompactCurrency,
  formatCurrency,
  formatDateTime,
  formatPercent,
  formatPhone,
  formatRelative,
} from '@/lib/format';
import { LEAD_STATUS_META } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { integrationsService } from '@/services/integrations.service';
import type { LeadStatus, PortalOverview } from '@/types';

type StatusFilter = 'ALL' | LeadStatus;

export default function PartnerPortalPage() {
  const { user } = useAuth();
  const { setFocusBrand } = useFocusBrand();
  const toast = useToast();

  const [overview, setOverview] = useState<PortalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const loadOverview = useCallback(
    async (mode: 'initial' | 'manual' | 'silent') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const data = await integrationsService.portalOverview();
        setOverview(data);
        setError(null);
        if (mode === 'manual') toast.info('Portal atualizado', 'Suas indicações foram sincronizadas agora.');
      } catch (loadError) {
        const message = getErrorMessage(loadError, 'Não foi possível carregar o seu portal agora.');
        if (mode === 'initial' && !overview) setError(message);
        else toast.error('Não foi possível atualizar o portal', message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toast],
  );

  useEffect(() => {
    void loadOverview('initial');
  }, [loadOverview]);

  // Modo Foco: o portal veste a paleta da marca do parceiro.
  useEffect(() => {
    if (!overview) return undefined;
    setFocusBrand({ id: overview.brand.id, name: overview.brand.name, slug: overview.brand.slug, theme: overview.brand.theme });
    return () => setFocusBrand(null);
  }, [overview, setFocusBrand]);

  const statusCounts = useMemo(() => {
    const leads = overview?.leads ?? [];
    return {
      all: leads.length,
      open: leads.filter((lead) => lead.status === 'OPEN').length,
      won: leads.filter((lead) => lead.status === 'WON').length,
      lost: leads.filter((lead) => lead.status === 'LOST').length,
    };
  }, [overview]);

  const filteredLeads = useMemo(() => {
    const leads = overview?.leads ?? [];
    const query = search.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');
    return leads.filter((lead) => {
      if (statusFilter !== 'ALL' && lead.status !== statusFilter) return false;
      if (!query) return true;
      const haystack = `${lead.contactName} ${lead.contactPhone} ${lead.contactTags.join(' ')} ${lead.stageName} ${lead.lossReason ?? ''}`.toLowerCase();
      if (haystack.includes(query)) return true;
      return digits.length >= 3 && lead.contactPhone.replace(/\D/g, '').includes(digits);
    });
  }, [overview, search, statusFilter]);

  if (loading && !overview) {
    if (error) {
      return (
        <div className="page page--centered">
          <ErrorState
            title="Portal indisponível"
            description={error}
            onRetry={() => void loadOverview('initial')}
          />
        </div>
      );
    }
    return <FullScreenLoader label="Abrindo o seu portal…" />;
  }

  if (!overview) {
    return (
      <div className="page">
        <div className="card contacts-state">
          <ErrorState
            title="Portal indisponível"
            description={error ?? 'Não foi possível carregar as suas indicações.'}
            onRetry={() => void loadOverview('initial')}
          />
        </div>
      </div>
    );
  }

  const { brand, metrics } = overview;
  const filtersActive = search.trim() !== '' || statusFilter !== 'ALL';

  const statusPills: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'Todas', count: statusCounts.all },
    { key: 'OPEN', label: 'Em aberto', count: statusCounts.open },
    { key: 'WON', label: 'Ganhas', count: statusCounts.won },
    { key: 'LOST', label: 'Perdidas', count: statusCounts.lost },
  ];

  return (
    <div className="page portal-page">
      <section className="portal-hero" style={brandStyle(brand.theme)} aria-label={`Portal do parceiro ${brand.name}`}>
        <span className="portal-hero__watermark" aria-hidden="true">
          {brand.name}
        </span>
        <div className="portal-hero__glow" aria-hidden="true" />
        <div className="portal-hero__main">
          <div className="portal-hero__top">
            <span className="portal-hero__orb" aria-hidden="true">
              <OrbitalMark size={26} />
            </span>
            <div className="portal-hero__badges">
              <span className="portal-hero__badge">
                <Handshake size={12} aria-hidden="true" />
                Portal do parceiro
              </span>
              <span className="portal-hero__badge portal-hero__badge--secure">
                <ShieldCheck size={12} aria-hidden="true" />
                Acesso seguro
              </span>
            </div>
          </div>
          <p className="portal-hero__kicker">Olá, {firstName(user?.name) || 'parceiro'} · Marca {brand.name}</p>
          <h1 className="portal-hero__title">
            Suas indicações, <em>em órbita</em>.
          </h1>
          <p className="portal-hero__text">
            Acompanhe o andamento de cada indicação que você enviou para a {brand.name}. Você vê somente os leads indicados
            por você — com etapa atual, status, valor estimado e o momento da última atualização.
          </p>
        </div>
        <div className="portal-hero__side">
          <div className="portal-hero__brand-card">
            <span className="portal-hero__brand-dot" aria-hidden="true" />
            <div>
              <span className="portal-hero__brand-label">Marca parceira</span>
              <strong className="portal-hero__brand-name">{brand.name}</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--on-brand portal-hero__refresh"
            onClick={() => void loadOverview('manual')}
            disabled={refreshing}
          >
            {refreshing ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
            {refreshing ? 'Atualizando…' : 'Atualizar indicações'}
          </button>
        </div>
      </section>

      <section className="kpi-strip portal-metrics" aria-label="Resumo das suas indicações">
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Handshake size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Indicações enviadas</p>
            <p className="kpi-card__value">{metrics.total}</p>
            <p className="kpi-card__hint">Total de leads vinculados a você</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <Inbox size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Em aberto</p>
            <p className="kpi-card__value">{metrics.open}</p>
            <p className="kpi-card__hint">Em atendimento ou negociação</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <Trophy size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Ganhas</p>
            <p className="kpi-card__value">{metrics.won}</p>
            <p className="kpi-card__hint">Negócios fechados</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <XCircle size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Perdidas</p>
            <p className="kpi-card__value">{metrics.lost}</p>
            <p className="kpi-card__hint">Oportunidades encerradas</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <Sparkles size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Conversão</p>
            <p className="kpi-card__value">{formatPercent(metrics.conversionRate)}</p>
            <p className="kpi-card__hint">Ganhas sobre indicações encerradas</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <CircleDollarSign size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Valor em negociação</p>
            <p className="kpi-card__value">{formatCompactCurrency(metrics.pipelineValue)}</p>
            <p className="kpi-card__hint" title={formatCurrency(metrics.pipelineValue, true)}>
              Soma das indicações em aberto
            </p>
          </div>
        </div>
      </section>

      <section className="card portal-leads" aria-labelledby="portal-leads-title">
        <header className="portal-leads__head">
          <div>
            <p className="kicker">Acompanhamento</p>
            <h2 className="portal-leads__title" id="portal-leads-title">
              Minhas indicações
            </h2>
            <p className="portal-leads__sub">
              {metrics.total === 0
                ? 'As indicações vinculadas ao seu acesso aparecem aqui.'
                : `${metrics.total} ${metrics.total === 1 ? 'indicação vinculada' : 'indicações vinculadas'} ao seu acesso.`}
            </p>
          </div>
          <div className="search-box portal-leads__search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="input"
              placeholder="Buscar por nome, telefone ou etapa"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar indicações"
            />
          </div>
        </header>

        <div className="portal-leads__filters" role="tablist" aria-label="Filtrar por status">
          {statusPills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === pill.key}
              className={`filter-pill ${statusFilter === pill.key ? 'is-active' : ''}`.trim()}
              onClick={() => setStatusFilter(pill.key)}
            >
              {pill.label}
              <span className="filter-pill__count">{pill.count}</span>
            </button>
          ))}
          {filtersActive ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm portal-leads__clear"
              onClick={() => {
                setSearch('');
                setStatusFilter('ALL');
              }}
            >
              Limpar filtros
            </button>
          ) : null}
        </div>

        {overview.leads.length === 0 ? (
          <EmptyState
            icon={Handshake}
            title="Nenhuma indicação por aqui ainda"
            description={`Quando você indicar um cliente para a ${brand.name} e o time cadastrar o lead, o acompanhamento aparece neste painel.`}
          />
        ) : filteredLeads.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Nenhuma indicação encontrada"
            description="Ajuste a busca ou selecione outro status para ver suas indicações."
            action={
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                }}
              >
                Limpar filtros
              </button>
            }
          />
        ) : (
          <>
            <div className="portal-table-scroll">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th scope="col">Cliente indicado</th>
                    <th scope="col">Etapa atual</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="portal-table__num">
                      Valor estimado
                    </th>
                    <th scope="col" className="portal-table__hide-sm">
                      Atualizado
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => {
                    const statusMeta = LEAD_STATUS_META[lead.status];
                    return (
                      <tr key={lead.id}>
                        <td>
                          <div className="portal-table__contact">
                            <Avatar name={lead.contactName} size="sm" tone="accent" accent={brand.theme.primary} />
                            <div className="portal-table__contact-text">
                              <span className="portal-table__name">{lead.contactName}</span>
                              <span className="portal-table__sub">
                                <Phone size={11} aria-hidden="true" />
                                {formatPhone(lead.contactPhone)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="portal-table__stage">
                            <span style={{ background: lead.stageColor }} aria-hidden="true" />
                            {lead.stageName}
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span>
                          {lead.status === 'LOST' && lead.lossReason ? (
                            <small className="portal-table__loss">{lead.lossReason}</small>
                          ) : null}
                        </td>
                        <td className="portal-table__num">
                          {lead.estimatedValue > 0 ? (
                            <span className="portal-table__value">{formatCurrency(lead.estimatedValue)}</span>
                          ) : (
                            <span className="faint">A definir</span>
                          )}
                        </td>
                        <td className="portal-table__hide-sm">
                          <span className="portal-table__time" title={`Indicado em ${formatDateTime(lead.createdAt)}`}>
                            <CalendarClock size={11} aria-hidden="true" />
                            {formatRelative(lead.updatedAt)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <footer className="portal-leads__foot">
              <span>
                Exibindo {filteredLeads.length} de {overview.leads.length} {overview.leads.length === 1 ? 'indicação' : 'indicações'}
                {statusFilter !== 'ALL' ? ` · ${LEAD_STATUS_META[statusFilter].label}` : ''}
              </span>
              <span className="portal-leads__secure">
                <Lock size={12} aria-hidden="true" />
                Você vê apenas os leads indicados por você
              </span>
            </footer>
          </>
        )}
      </section>

      <p className="portal-foot">
        <ArrowUpRight size={13} aria-hidden="true" />
        Precisa de detalhes sobre uma indicação? Fale com o time comercial da {brand.name} e informe o nome do cliente.
      </p>
    </div>
  );
}
