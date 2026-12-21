'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRightLeft,
  CircleDollarSign,
  Kanban,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
  Trophy,
  UserRound,
  XCircle,
} from 'lucide-react';
import { KanbanBoard } from '@/components/kanban/kanban-board';
import { LeadDrawer } from '@/components/kanban/lead-drawer';
import { LossReasonModal, NewLeadModal } from '@/components/kanban/lead-modals';
import { ErrorState, PageLoader } from '@/components/ui/feedback';
import { BrandTabs } from '@/components/ui/brand-tabs';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';
import { useSocketEvent } from '@/hooks/use-socket';
import { useToast } from '@/hooks/use-toast';
import { formatCompactCurrency, formatCurrency, formatNumber, formatPercent } from '@/lib/format';
import { getErrorMessage } from '@/services/api';
import { crmService } from '@/services/crm.service';
import type { Brand, Lead, PipelineBoard, TeamMember } from '@/types';

function brandLite(brand: Brand) {
  return { id: brand.id, name: brand.name, slug: brand.slug, theme: brand.theme };
}

function PipelinesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { user, brands } = useAuth();
  const { setFocusBrand } = useFocusBrand();

  const brandSlugParam = searchParams.get('brand');
  const leadParam = searchParams.get('lead');

  const brand = useMemo<Brand | null>(() => {
    if (brands.length === 0) return null;
    return brands.find((item) => item.slug === brandSlugParam) ?? brands[0] ?? null;
  }, [brands, brandSlugParam]);

  const [board, setBoard] = useState<PipelineBoard | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(leadParam);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [savingLead, setSavingLead] = useState(false);

  const [movingLeadId, setMovingLeadId] = useState<string | null>(null);
  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);

  const [pendingLoss, setPendingLoss] = useState<{ lead: Lead; stageId: string } | null>(null);
  const [lossReason, setLossReason] = useState('');
  const [lossSaving, setLossSaving] = useState(false);

  const brandId = brand?.id ?? null;
  const brandSlug = brand?.slug ?? null;

  // Mantém o drawer sincronizado com ?lead= (links vindos do chat, por exemplo).
  useEffect(() => {
    if (leadParam) setDrawerLeadId(leadParam);
  }, [leadParam]);

  // Modo Foco: o tema do app assume a paleta da marca selecionada.
  useEffect(() => {
    if (!brand) return;
    setFocusBrand(brandLite(brand));
  }, [brand, setFocusBrand]);

  useEffect(() => () => setFocusBrand(null), [setFocusBrand]);

  const loadBoard = useCallback(
    async (selectedBrandId: string, mode: 'initial' | 'silent' | 'manual') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const [freshBoard, freshTeam] = await Promise.all([
          crmService.getPipelineBoard(selectedBrandId),
          crmService.getTeam(selectedBrandId).catch(() => [] as TeamMember[]),
        ]);
        setBoard(freshBoard);
        setTeam(freshTeam);
        setError(null);
        if (mode === 'manual') toast.info('Funil sincronizado', 'Os leads e etapas foram atualizados agora.');
      } catch (loadError) {
        const message = getErrorMessage(loadError, 'Não foi possível carregar o funil desta marca.');
        if (mode === 'initial') setError(message);
        else toast.error('Não foi possível atualizar o funil', message);
      } finally {
        if (mode === 'initial') setLoading(false);
        if (mode === 'manual') setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!brandId) return;
    setBoard(null);
    setDrawerLeadId((current) => (current && leadParam === current ? current : null));
    setPendingLoss(null);
    setDragLeadId(null);
    setDragOverStageId(null);
    void loadBoard(brandId, 'initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId, loadBoard]);

  const applyLeadToBoard = useCallback((lead: Lead) => {
    setBoard((previous) => {
      if (!previous) return previous;
      if (!previous.stages.some((stage) => stage.id === lead.stageId)) return previous;
      const stages = previous.stages.map((stage) => {
        const existsHere = stage.leads.some((item) => item.id === lead.id);
        if (stage.id === lead.stageId) {
          const leads = existsHere ? stage.leads.map((item) => (item.id === lead.id ? lead : item)) : [lead, ...stage.leads];
          return { ...stage, leads };
        }
        if (!existsHere) return stage;
        return { ...stage, leads: stage.leads.filter((item) => item.id !== lead.id) };
      });
      return { ...previous, stages };
    });
  }, []);

  // ── Tempo real: qualquer atendente movendo/atualizando um lead reflete aqui ──
  useSocketEvent('lead:updated', (payload) => {
    if (!brandId || payload.brandId !== brandId) return;
    applyLeadToBoard(payload.lead);
  });

  const changeBrand = (value: string | 'all', next: Brand | null) => {
    if (!next) return;
    setDrawerLeadId(null);
    setSearch('');
    setOnlyMine(false);
    router.replace(`/pipelines?brand=${next.slug}`, { scroll: false });
  };

  const openLead = (lead: Lead) => {
    setDrawerLeadId(lead.id);
    if (brandSlug) router.replace(`/pipelines?brand=${brandSlug}&lead=${lead.id}`, { scroll: false });
  };

  const closeDrawer = () => {
    if (savingLead) return;
    setDrawerLeadId(null);
    if (brandSlug) router.replace(`/pipelines?brand=${brandSlug}`, { scroll: false });
  };

  const executeMove = useCallback(
    async (lead: Lead, targetStageId: string, reason?: string): Promise<boolean> => {
      if (movingLeadId) return false;
      setMovingLeadId(lead.id);
      try {
        const updated = await crmService.updateLead(lead.id, {
          stageId: targetStageId,
          ...(reason ? { lossReason: reason } : {}),
        });
        applyLeadToBoard(updated);
        if (updated.status === 'WON') {
          toast.success('Lead ganho!', `${updated.contactName} foi convertido em “${updated.stageName}”.`);
        } else if (updated.status === 'LOST') {
          toast.info('Lead marcado como perdido', `${updated.contactName} · ${reason ?? updated.lossReason ?? ''}`);
        } else {
          toast.success('Etapa atualizada', `${updated.contactName} agora está em “${updated.stageName}”.`);
        }
        return true;
      } catch (moveError) {
        toast.error('Não foi possível mover o lead', getErrorMessage(moveError));
        return false;
      } finally {
        setMovingLeadId(null);
      }
    },
    [applyLeadToBoard, movingLeadId, toast],
  );

  const requestMove = useCallback(
    (lead: Lead, targetStageId: string) => {
      if (targetStageId === lead.stageId || !board) return;
      const target = board.stages.find((stage) => stage.id === targetStageId);
      if (!target) return;
      if (target.isLost) {
        setPendingLoss({ lead, stageId: targetStageId });
        setLossReason('');
        return;
      }
      void executeMove(lead, targetStageId);
    },
    [board, executeMove],
  );

  const confirmLoss = async () => {
    if (!pendingLoss || lossSaving) return;
    const reason = lossReason.trim();
    if (reason.length < 3) return;
    setLossSaving(true);
    const ok = await executeMove(pendingLoss.lead, pendingLoss.stageId, reason);
    setLossSaving(false);
    if (ok) {
      setPendingLoss(null);
      setLossReason('');
    }
  };

  const handleSaveLead = async (
    lead: Lead,
    input: { estimatedValue: number; assignedUserId: string | null },
  ): Promise<boolean> => {
    if (savingLead) return false;
    setSavingLead(true);
    try {
      const updated = await crmService.updateLead(lead.id, input);
      applyLeadToBoard(updated);
      toast.success('Lead atualizado', `As informações de ${updated.contactName} foram salvas.`);
      return true;
    } catch (saveError) {
      toast.error('Não foi possível salvar o lead', getErrorMessage(saveError));
      return false;
    } finally {
      setSavingLead(false);
    }
  };

  const handleLeadCreated = (lead: Lead) => {
    applyLeadToBoard(lead);
    setDrawerLeadId(lead.id);
    if (brandSlug) router.replace(`/pipelines?brand=${brandSlug}&lead=${lead.id}`, { scroll: false });
  };

  const handleDropStage = (stageId: string) => {
    setDragOverStageId(null);
    const leadId = dragLeadId;
    setDragLeadId(null);
    if (!leadId || !board) return;
    const lead = board.stages.flatMap((stage) => stage.leads).find((item) => item.id === leadId);
    if (lead) requestMove(lead, stageId);
  };

  // ── Dados derivados ────────────────────────────────────────────────────────
  const metrics = useMemo(() => {
    const leads = board?.stages.flatMap((stage) => stage.leads) ?? [];
    const won = leads.filter((lead) => lead.status === 'WON');
    const lost = leads.filter((lead) => lead.status === 'LOST');
    const open = leads.filter((lead) => lead.status === 'OPEN');
    const openValue = open.reduce((sum, lead) => sum + (lead.estimatedValue ?? 0), 0);
    const wonValue = won.reduce((sum, lead) => sum + (lead.estimatedValue ?? 0), 0);
    const closed = won.length + lost.length;
    return {
      total: leads.length,
      open: open.length,
      won: won.length,
      lost: lost.length,
      openValue,
      wonValue,
      conversion: closed > 0 ? (won.length / closed) * 100 : 0,
    };
  }, [board]);

  const visibleBoard = useMemo<PipelineBoard | null>(() => {
    if (!board) return null;
    const query = search.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');
    if (!query && !onlyMine) return board;
    return {
      ...board,
      stages: board.stages.map((stage) => ({
        ...stage,
        leads: stage.leads.filter((lead) => {
          if (onlyMine && lead.assignedUserId !== user?.id) return false;
          if (!query) return true;
          const haystack = `${lead.contactName} ${lead.contactPhone} ${lead.contactTags.join(' ')} ${lead.assignedUserName ?? ''}`.toLowerCase();
          if (haystack.includes(query)) return true;
          return digits.length >= 3 && lead.contactPhone.replace(/\D/g, '').includes(digits);
        }),
      })),
    };
  }, [board, search, onlyMine, user?.id]);

  const visibleCount = useMemo(
    () => visibleBoard?.stages.reduce((sum, stage) => sum + stage.leads.length, 0) ?? 0,
    [visibleBoard],
  );

  const drawerLead = useMemo(() => {
    if (!board || !drawerLeadId) return null;
    return board.stages.flatMap((stage) => stage.leads).find((lead) => lead.id === drawerLeadId) ?? null;
  }, [board, drawerLeadId]);

  const pendingLossStage = pendingLoss && board ? board.stages.find((stage) => stage.id === pendingLoss.stageId) ?? null : null;
  const filtersActive = search.trim() !== '' || onlyMine;

  if (!brand) {
    return (
      <div className="page">
        <PageLoader label="Carregando marcas…" />
      </div>
    );
  }

  return (
    <div className="page pipelines-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <Kanban size={13} aria-hidden="true" />
            Pipeline comercial {board ? `· ${board.pipeline.name}` : ''}
          </p>
          <h1 className="page-header__title">
            Do primeiro contato ao <em>ganho</em>.
          </h1>
          <p className="page-header__description">
            Arraste os cartões entre as etapas ou use “Mover para” em cada lead. {brand.name} está em Modo Foco: cada mudança
            de etapa atualiza o valor do funil e os relatórios da marca em tempo real.
          </p>
        </div>

        <div className="page-header__actions">
          <div className="search-box pipelines-page__search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="input"
              placeholder="Buscar por nome, telefone ou tag"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Filtrar leads no quadro"
            />
          </div>
          <button
            type="button"
            className={`btn btn--secondary btn--sm ${onlyMine ? 'is-active-toggle' : ''}`.trim()}
            onClick={() => setOnlyMine((value) => !value)}
            aria-pressed={onlyMine}
            title="Mostrar somente leads atribuídos a você"
          >
            <UserRound size={14} aria-hidden="true" />
            Meus leads
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => void loadBoard(brand.id, 'manual')}
            disabled={refreshing || loading}
            title="Atualizar funil"
            aria-label="Atualizar funil"
          >
            <RefreshCw size={14} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn--primary" onClick={() => setNewLeadOpen(true)} disabled={!board}>
            <Plus size={16} aria-hidden="true" />
            Novo lead
          </button>
        </div>
      </header>

      <div className="pipelines-toolbar">
        <BrandTabs brands={brands} value={brand.id} onChange={changeBrand} ariaLabel="Selecionar marca do funil" />
        {filtersActive ? (
          <div className="pipelines-toolbar__filter">
            <span>
              Exibindo <strong>{visibleCount}</strong> de {metrics.total} leads
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setSearch('');
                setOnlyMine(false);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : null}
      </div>

      <section className="kpi-strip" aria-label={`Indicadores do funil de ${brand.name}`}>
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Target size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Leads no funil</p>
            <p className="kpi-card__value">{formatNumber(metrics.total)}</p>
            <p className="kpi-card__hint">
              {metrics.open} em aberto · {metrics.won} ganhos · {metrics.lost} perdidos
            </p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <CircleDollarSign size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Valor em aberto</p>
            <p className="kpi-card__value">{formatCompactCurrency(metrics.openValue)}</p>
            <p className="kpi-card__hint" title={formatCurrency(metrics.openValue, true)}>
              {formatCurrency(metrics.openValue)} em negociação
            </p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <Trophy size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Receita ganha</p>
            <p className="kpi-card__value">{formatCompactCurrency(metrics.wonValue)}</p>
            <p className="kpi-card__hint">{metrics.won} {metrics.won === 1 ? 'negócio fechado' : 'negócios fechados'}</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <TrendingUp size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Conversão</p>
            <p className="kpi-card__value">{formatPercent(metrics.conversion)}</p>
            <p className="kpi-card__hint">Ganhos sobre leads encerrados</p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="pipelines-state card">
          <PageLoader label={`Montando o funil de ${brand.name}…`} />
        </div>
      ) : error ? (
        <div className="pipelines-state card">
          <ErrorState
            title="Não foi possível carregar o funil"
            description={error}
            onRetry={() => void loadBoard(brand.id, 'initial')}
          />
        </div>
      ) : visibleBoard && board ? (
        <>
          {board.stages.length === 0 ? (
            <div className="pipelines-state card">
              <ErrorState
                title="Este funil ainda não tem etapas"
                description="Cadastre etapas para a marca ou fale com o administrador para configurar o pipeline padrão."
              />
            </div>
          ) : (
            <KanbanBoard
              board={visibleBoard}
              brand={brand}
              team={team}
              movingLeadId={movingLeadId}
              draggingLeadId={dragLeadId}
              dragOverStageId={dragOverStageId}
              onDragStart={(lead) => {
                setDragLeadId(lead.id);
                setDragOverStageId(null);
              }}
              onDragEnd={() => {
                setDragLeadId(null);
                setDragOverStageId(null);
              }}
              onDragOverStage={setDragOverStageId}
              onDropStage={handleDropStage}
              onOpenLead={openLead}
              onQuickMove={requestMove}
            />
          )}

          {filtersActive && visibleCount === 0 ? (
            <div className="pipelines-empty-filter card">
              <AlertTriangle size={18} aria-hidden="true" />
              <div>
                <p>Nenhum lead corresponde ao filtro atual.</p>
                <span>Tente outro nome, telefone ou limpe os filtros para ver o funil completo.</span>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  setSearch('');
                  setOnlyMine(false);
                }}
              >
                Limpar filtros
              </button>
            </div>
          ) : null}

          <div className="pipelines-legend">
            <span>
              <ArrowRightLeft size={13} aria-hidden="true" />
              Arraste os cartões entre colunas ou escolha o destino em “Mover para…”
            </span>
            <span>
              <XCircle size={13} aria-hidden="true" />
              Mover para uma etapa de perda exige um motivo — registrado na timeline e nos relatórios.
            </span>
            <span>
              <Loader2 size={13} aria-hidden="true" />
              Atualizações de outros atendentes chegam em tempo real.
            </span>
          </div>
        </>
      ) : null}

      <LeadDrawer
        open={Boolean(drawerLead)}
        lead={drawerLead}
        brand={brand}
        stages={board?.stages ?? []}
        team={team}
        saving={savingLead}
        onClose={closeDrawer}
        onRequestStageChange={(lead, targetStageId) => {
          if (targetStageId === lead.stageId) return;
          requestMove(lead, targetStageId);
        }}
        onSave={handleSaveLead}
      />

      <NewLeadModal
        open={newLeadOpen}
        brand={brand}
        stages={board?.stages ?? []}
        team={team}
        onClose={() => setNewLeadOpen(false)}
        onCreated={handleLeadCreated}
      />

      <LossReasonModal
        open={Boolean(pendingLoss)}
        leadName={pendingLoss?.lead.contactName ?? null}
        stageName={pendingLossStage?.name ?? null}
        reason={lossReason}
        loading={lossSaving}
        onChange={setLossReason}
        onConfirm={() => void confirmLoss()}
        onClose={() => {
          setPendingLoss(null);
          setLossReason('');
        }}
      />
    </div>
  );
}

export default function PipelinesPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <PageLoader label="Carregando pipeline…" />
        </div>
      }
    >
      <PipelinesContent />
    </Suspense>
  );
}
