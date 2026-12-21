'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bot,
  Building2,
  CircleSlash,
  Layers,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { BrandFormModal } from '@/components/brands/brand-form-modal';
import { RoleGate } from '@/components/layout/auth-guard';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { brandStyle } from '@/lib/brand';
import { formatDateTime, formatRelative } from '@/lib/format';
import { AI_MODE_META } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { brandsService } from '@/services/brands.service';
import type { Brand } from '@/types';

function BrandsContent() {
  const { brands, refreshBrands, replaceBrand } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(brands.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<Brand | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (brands.length > 0) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await refreshBrands();
        if (!cancelled) setLoadError(null);
      } catch (error) {
        if (!cancelled) setLoadError(getErrorMessage(error, 'Não foi possível carregar as marcas.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brands.length, refreshBrands]);

  const metrics = useMemo(() => {
    const active = brands.filter((brand) => brand.isActive).length;
    const customFields = brands.reduce((sum, brand) => sum + (brand.customFields?.length ?? 0), 0);
    const withAuto = brands.filter((brand) => brand.aiConfig?.mode === 'AUTO').length;
    const withCopilot = brands.filter((brand) => brand.aiConfig?.mode === 'COPILOT').length;
    return { total: brands.length, active, paused: brands.length - active, customFields, withAuto, withCopilot };
  }, [brands]);

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshBrands();
      setLoadError(null);
      toast.info('Marcas sincronizadas', 'A lista foi atualizada com os dados do servidor.');
    } catch (error) {
      toast.error('Não foi possível atualizar as marcas', getErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  };

  const openCreate = () => {
    setEditingBrand(null);
    setFormOpen(true);
  };

  const openEdit = (brand: Brand) => {
    setEditingBrand(brand);
    setFormOpen(true);
  };

  const handleSaved = (updated: Brand) => {
    replaceBrand(updated);
  };

  const applyActiveState = async (brand: Brand, isActive: boolean) => {
    if (togglingId) return;
    setTogglingId(brand.id);
    try {
      const updated = await brandsService.update(brand.id, { isActive });
      replaceBrand(updated);
      if (isActive) {
        toast.success('Marca reativada', `${updated.name} voltou a ficar ativa na operação.`);
      } else {
        toast.info('Marca pausada', `${updated.name} foi marcada como inativa. O histórico continua preservado.`);
      }
      setDeactivateTarget(null);
    } catch (error) {
      toast.error('Não foi possível alterar o status da marca', getErrorMessage(error));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="page brands-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <Building2 size={13} aria-hidden="true" />
            Administração
          </p>
          <h1 className="page-header__title">
            Marcas com <em>identidade própria</em>.
          </h1>
          <p className="page-header__description">
            Cada marca tem paleta, campos de ficha, canais, agente de IA e funil próprios. A cor primária define botões, bolhas,
            realces e o tema do Modo Foco — o isolamento entre marcas é garantido no servidor.
          </p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="btn btn--secondary" onClick={() => void handleManualRefresh()} disabled={refreshing || loading}>
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </button>
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <Plus size={16} aria-hidden="true" />
            Nova marca
          </button>
        </div>
      </header>

      <section className="kpi-strip" aria-label="Resumo do ecossistema de marcas">
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Building2 size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Marcas no ecossistema</p>
            <p className="kpi-card__value">{metrics.total}</p>
            <p className="kpi-card__hint">
              {metrics.active} ativas · {metrics.paused} pausadas
            </p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <Layers size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Campos personalizados</p>
            <p className="kpi-card__value">{metrics.customFields}</p>
            <p className="kpi-card__hint">Distribuídos entre as fichas de contato</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <Sparkles size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Marcas com IA ativa</p>
            <p className="kpi-card__value">{metrics.withAuto + metrics.withCopilot}</p>
            <p className="kpi-card__hint">
              {metrics.withCopilot} em copiloto · {metrics.withAuto} em automático
            </p>
          </div>
        </div>
      </section>

      <p className="note-banner note-banner--brand brands-note">
        <Palette size={15} aria-hidden="true" />
        <span>
          <strong>Modo Foco:</strong> ao abrir o chat, o funil ou o portal de uma marca, a paleta dela assume o tema do app. A
          barra lateral permanece neutra para reforçar o contexto. O contraste do texto sobre a cor primária é calculado
          automaticamente.
        </span>
      </p>

      {loading ? (
        <div className="brands-grid" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="brand-card brand-card--skeleton">
              <span className="skeleton" style={{ width: '100%', height: 136, borderRadius: 18 }} />
              <span className="skeleton" style={{ width: '60%', height: 16, marginTop: 16 }} />
              <span className="skeleton" style={{ width: '85%', height: 12, marginTop: 10 }} />
              <span className="skeleton" style={{ width: '100%', height: 38, marginTop: 18, borderRadius: 12 }} />
            </div>
          ))}
        </div>
      ) : loadError && brands.length === 0 ? (
        <div className="card contacts-state">
          <ErrorState
            title="Não foi possível carregar as marcas"
            description={loadError}
            onRetry={() => {
              setLoading(true);
              void refreshBrands().finally(() => setLoading(false));
            }}
          />
        </div>
      ) : brands.length === 0 ? (
        <div className="card contacts-state">
          <EmptyState
            icon={Building2}
            title="Nenhuma marca cadastrada"
            description="Crie a primeira marca para começar a organizar canais, funis e agentes de IA."
            action={
              <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
                <Plus size={14} aria-hidden="true" />
                Criar primeira marca
              </button>
            }
          />
        </div>
      ) : (
        <div className="brands-grid">
          {brands.map((brand, index) => {
            const aiMeta = AI_MODE_META[brand.aiConfig?.mode ?? 'COPILOT'];
            const busy = togglingId === brand.id;
            return (
              <article
                key={brand.id}
                className={`brand-card ${brand.isActive ? '' : 'is-paused'}`.trim()}
                style={brandStyle(brand.theme)}
                aria-busy={busy}
              >
                <div className="brand-card__cover">
                  <span className="brand-card__watermark" aria-hidden="true">
                    {brand.name}
                  </span>
                  <div className="brand-card__cover-top">
                    <span className="brand-card__orb" aria-hidden="true">
                      <OrbitalMark size={26} />
                    </span>
                    <span className={`brand-card__state ${brand.isActive ? 'is-active' : 'is-paused'}`.trim()}>
                      {brand.isActive ? <span className="live-dot" aria-hidden="true" /> : <CircleSlash size={11} aria-hidden="true" />}
                      {brand.isActive ? 'Ativa' : 'Pausada'}
                    </span>
                  </div>
                  <div className="brand-card__cover-text">
                    <p className="brand-card__kicker">Marca {String(index + 1).padStart(2, '0')}</p>
                    <h2 className="brand-card__name">{brand.name}</h2>
                    <p className="brand-card__slug">/{brand.slug}</p>
                  </div>
                </div>

                <div className="brand-card__body">
                  <div className="brand-card__swatches" aria-label={`Paleta: ${brand.theme.primary} e ${brand.theme.secondary}`}>
                    <span className="brand-swatch">
                      <span className="brand-swatch__chip" style={{ background: brand.theme.primary }} aria-hidden="true" />
                      <span className="brand-swatch__text">
                        <small>Primária</small>
                        <strong className="mono">{brand.theme.primary}</strong>
                      </span>
                    </span>
                    <span className="brand-swatch">
                      <span className="brand-swatch__chip" style={{ background: brand.theme.secondary }} aria-hidden="true" />
                      <span className="brand-swatch__text">
                        <small>Secundária</small>
                        <strong className="mono">{brand.theme.secondary}</strong>
                      </span>
                    </span>
                  </div>

                  <dl className="brand-card__facts">
                    <div>
                      <dt>Agente de IA</dt>
                      <dd>
                        <span className={`badge badge--${aiMeta.tone}`}>
                          <Bot size={11} aria-hidden="true" />
                          {aiMeta.label}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Campos da ficha</dt>
                      <dd>
                        <strong>{brand.customFields?.length ?? 0}</strong>
                        {(brand.customFields?.length ?? 0) === 1 ? ' campo' : ' campos'}
                      </dd>
                    </div>
                    <div>
                      <dt>Criada em</dt>
                      <dd>{formatDateTime(brand.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>Última atualização</dt>
                      <dd title={formatDateTime(brand.updatedAt)}>{formatRelative(brand.updatedAt)}</dd>
                    </div>
                  </dl>

                  <div className="brand-card__actions">
                    <Link href={`/brands/${brand.slug}/chat`} className="btn btn--primary btn--sm brand-card__focus" title={`Abrir ${brand.name} no Modo Foco`}>
                      <Sparkles size={14} aria-hidden="true" />
                      Modo Foco
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => openEdit(brand)}>
                      <Pencil size={13} aria-hidden="true" />
                      Editar
                    </button>
                    {brand.isActive ? (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm brand-card__pause"
                        onClick={() => setDeactivateTarget(brand)}
                        disabled={busy}
                        title="Pausar marca"
                      >
                        {busy ? <Loader2 size={13} className="is-spinning" aria-hidden="true" /> : <PowerOff size={13} aria-hidden="true" />}
                        Pausar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm brand-card__activate"
                        onClick={() => void applyActiveState(brand, true)}
                        disabled={busy}
                        title="Reativar marca"
                      >
                        {busy ? <Loader2 size={13} className="is-spinning" aria-hidden="true" /> : <Power size={13} aria-hidden="true" />}
                        Ativar
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BrandFormModal
        open={formOpen}
        brand={editingBrand}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <Modal
        open={Boolean(deactivateTarget)}
        onClose={() => {
          if (!togglingId) setDeactivateTarget(null);
        }}
        title="Pausar marca?"
        kicker="Confirmação"
        subtitle={
          deactivateTarget
            ? `“${deactivateTarget.name}” ficará marcada como inativa até ser reativada.`
            : undefined
        }
        size="sm"
        locked={Boolean(togglingId)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeactivateTarget(null)} disabled={Boolean(togglingId)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                if (deactivateTarget) void applyActiveState(deactivateTarget, false);
              }}
              disabled={Boolean(togglingId)}
            >
              {togglingId ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <PowerOff size={15} aria-hidden="true" />}
              {togglingId ? 'Pausando…' : 'Pausar marca'}
            </button>
          </>
        }
      >
        <div className="brand-deactivate">
          <p className="context-hint">
            O histórico de conversas, leads, canais e configurações é preservado. A marca deixa de aparecer como ativa nas
            listagens administrativas e pode ser reativada a qualquer momento.
          </p>
          <p className="context-hint">
            Para retomar a operação depois, basta clicar em <strong>Ativar</strong> no cartão da marca.
          </p>
        </div>
      </Modal>
    </div>
  );
}

export default function BrandsPage() {
  return (
    <RoleGate
      allowed={['SUPER_ADMIN']}
      title="Administração de marcas"
      description="Somente Super Admins podem criar, editar ou pausar marcas e alterar paletas. Fale com o administrador da sua conta se precisar de acesso."
    >
      <BrandsContent />
    </RoleGate>
  );
}
