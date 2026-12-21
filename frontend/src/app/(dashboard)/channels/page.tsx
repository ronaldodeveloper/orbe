'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CircleCheck,
  KeyRound,
  Loader2,
  PlugZap,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
  Unplug,
  Webhook,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BrandTabs } from '@/components/ui/brand-tabs';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/hooks/use-auth';
import { useSocketEvent } from '@/hooks/use-socket';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle } from '@/lib/brand';
import { formatDateTime, formatPhone, formatRelative } from '@/lib/format';
import { CHANNEL_STATUS_META, PROVIDER_LABEL } from '@/lib/labels';
import { canManageChannels } from '@/lib/permissions';
import { getErrorMessage } from '@/services/api';
import { channelsService } from '@/services/channels.service';
import type { Brand, Channel, ChannelStatus } from '@/types';

function channelProviderLabel(provider: string): string {
  return PROVIDER_LABEL[provider] ?? provider;
}

function metadataString(channel: Channel, key: string): string | null {
  const value = channel.metadata?.[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

function maskExternalId(value: string | null): string {
  if (!value) return '';
  return value.length <= 6 ? value : `•••• ${value.slice(-6)}`;
}

export default function ChannelsPage() {
  const { user, brands } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const canManage = canManageChannels(user?.role);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [slugParam, setSlugParam] = useState<string | null>(null);
  const [paramsLoaded, setParamsLoaded] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<Channel | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSlugParam(params.get('brand'));
    setParamsLoaded(true);
  }, []);

  const selectedBrand = useMemo<Brand | null>(() => {
    if (brands.length === 0) return null;
    return brands.find((brand) => brand.slug === slugParam) ?? brands[0] ?? null;
  }, [brands, slugParam]);

  const loadChannels = useCallback(
    async (mode: 'initial' | 'manual' | 'silent') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const list = await channelsService.list();
        setChannels(list);
        setError(null);
      } catch (loadError) {
        const message = getErrorMessage(loadError, 'Não foi possível carregar os canais agora.');
        if (mode === 'initial') setError(message);
        else toast.error('Não foi possível atualizar os canais', message);
      } finally {
        if (mode === 'initial') setLoading(false);
        if (mode === 'manual') setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadChannels('initial');
  }, [loadChannels]);

  // Tempo real: qualquer alteração de status feita por outro admin aparece aqui.
  useSocketEvent('channel:updated', (payload) => {
    if (!brands.some((brand) => brand.id === payload.brandId)) return;
    const updated = payload.channel;
    setChannels((previous) => {
      const exists = previous.some((item) => item.id === updated.id);
      return exists ? previous.map((item) => (item.id === updated.id ? updated : item)) : [...previous, updated];
    });
  });

  const changeBrand = (value: string | 'all', brand: Brand | null) => {
    if (!brand) return;
    setSlugParam(brand.slug);
    setDisconnectTarget(null);
    router.replace(`/channels?brand=${brand.slug}`, { scroll: false });
  };

  const applyChannel = (updated: Channel) => {
    setChannels((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
  };

  const updateStatus = async (channel: Channel, status: ChannelStatus) => {
    if (!canManage || busyId) return;
    setBusyId(channel.id);
    try {
      const updated = await channelsService.updateStatus(channel.id, status);
      applyChannel(updated);
      const meta = CHANNEL_STATUS_META[status];
      if (status === 'CONNECTED') {
        toast.success('Canal conectado', `${channel.name} está online e pronto para enviar e receber mensagens.`);
      } else if (status === 'DISCONNECTED') {
        toast.info('Canal desconectado', `${channel.name} não enviará nem receberá mensagens até ser reconectado.`);
      } else {
        toast.info(`Canal atualizado`, `${channel.name} · ${meta.label}`);
      }
      setDisconnectTarget(null);
    } catch (updateError) {
      toast.error('Não foi possível alterar o status do canal', getErrorMessage(updateError));
    } finally {
      setBusyId(null);
    }
  };

  // ── Dados derivados ────────────────────────────────────────────────────────
  const brandChannels = useMemo(
    () => (selectedBrand ? channels.filter((channel) => channel.brandId === selectedBrand.id) : []),
    [channels, selectedBrand],
  );

  const scopedChannels = useMemo(
    () => (selectedBrand ? brandChannels : channels),
    [selectedBrand, brandChannels, channels],
  );

  const metrics = useMemo(() => {
    const connected = scopedChannels.filter((channel) => channel.status === 'CONNECTED').length;
    const connecting = scopedChannels.filter((channel) => channel.status === 'CONNECTING').length;
    const down = scopedChannels.filter((channel) => channel.status === 'DISCONNECTED' || channel.status === 'ERROR').length;
    const live = scopedChannels.filter((channel) => channel.mode === 'LIVE').length;
    return { total: scopedChannels.length, connected, connecting, down, live, sandbox: scopedChannels.length - live };
  }, [scopedChannels]);

  if (!paramsLoaded) {
    return (
      <div className="page">
        <PageLoader label="Carregando canais…" />
      </div>
    );
  }

  if (!selectedBrand) {
    return (
      <div className="page">
        <div className="card contacts-state">
          {brands.length === 0 && loading ? (
            <PageLoader label="Carregando marcas…" />
          ) : (
            <EmptyState
              icon={Radio}
              title="Nenhuma marca disponível"
              description="Seu perfil ainda não tem marcas atribuídas. Fale com um Super Admin para liberar o acesso."
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page channels-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <Radio size={13} aria-hidden="true" />
            Canais WhatsApp
          </p>
          <h1 className="page-header__title">
            Seus números, <em>orbitando</em> em sincronia.
          </h1>
          <p className="page-header__description">
            Acompanhe a saúde de cada número por marca. Canais em sandbox simulam o envio sem credenciais reais; em produção,
            as chaves ficam somente no servidor. O status do canal bloqueia ou libera o envio externo no workspace.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void loadChannels('manual')}
            disabled={refreshing || loading}
          >
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </header>

      <section className="kpi-strip" aria-label={`Resumo dos canais de ${selectedBrand.name}`}>
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Smartphone size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Canais em {selectedBrand.name}</p>
            <p className="kpi-card__value">{metrics.total}</p>
            <p className="kpi-card__hint">
              {metrics.live} em produção · {metrics.sandbox} em sandbox
            </p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <Wifi size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Conectados</p>
            <p className="kpi-card__value">{metrics.connected}</p>
            <p className="kpi-card__hint">Prontos para enviar e receber</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Loader2 size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Aguardando pareamento</p>
            <p className="kpi-card__value">{metrics.connecting}</p>
            <p className="kpi-card__hint">Leitura de QR Code ou validação do provedor</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className={`kpi-card__icon ${metrics.down > 0 ? 'kpi-card__icon--danger' : ''}`.trim()}>
            <WifiOff size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Requerem atenção</p>
            <p className="kpi-card__value">{metrics.down}</p>
            <p className="kpi-card__hint">Desconectados ou com erro de provedor</p>
          </div>
        </div>
      </section>

      <div className="channels-toolbar">
        <BrandTabs brands={brands} value={selectedBrand.id} onChange={changeBrand} ariaLabel="Selecionar marca dos canais" />
        {!canManage ? (
          <span className="channels-toolbar__readonly">
            <ShieldCheck size={13} aria-hidden="true" />
            Somente leitura · apenas Super Admin altera o status
          </span>
        ) : null}
      </div>

      {!canManage ? (
        <p className="note-banner channels-readonly-banner">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>
            Você pode consultar o status e o modo de cada canal. Conectar ou desconectar números é uma ação restrita ao
            Super Admin.
          </span>
        </p>
      ) : null}

      {loading && channels.length === 0 ? (
        <div className="channels-grid" aria-busy="true">
          {[0, 1].map((index) => (
            <div key={index} className="channel-card channel-card--skeleton">
              <span className="skeleton" style={{ width: 150, height: 18 }} />
              <span className="skeleton" style={{ width: 220, height: 26, marginTop: 18 }} />
              <span className="skeleton" style={{ width: '70%', height: 14, marginTop: 12 }} />
              <span className="skeleton" style={{ width: '100%', height: 66, marginTop: 20, borderRadius: 14 }} />
            </div>
          ))}
        </div>
      ) : error && channels.length === 0 ? (
        <div className="card contacts-state">
          <ErrorState
            title="Não foi possível carregar os canais"
            description={error}
            onRetry={() => void loadChannels('initial')}
          />
        </div>
      ) : brandChannels.length === 0 ? (
        <div className="card contacts-state">
          <EmptyState
            icon={Radio}
            title={`Nenhum canal em ${selectedBrand.name}`}
            description="Quando um número de WhatsApp for provisionado para esta marca, ele aparece aqui com status, provedor e modo de operação."
          />
        </div>
      ) : (
        <div className="channels-grid">
          {brandChannels.map((channel) => {
            const statusMeta = CHANNEL_STATUS_META[channel.status];
            const busy = busyId === channel.id;
            const isSandbox = channel.mode !== 'LIVE';
            const lastSync = metadataString(channel, 'lastSyncAt');
            return (
              <article
                key={channel.id}
                className={`channel-card channel-card--${channel.status}`}
                style={brandAccentStyle(selectedBrand.theme.primary)}
                aria-busy={busy}
              >
                <header className="channel-card__top">
                  <span className="brand-pill">
                    <span className="brand-pill__dot" aria-hidden="true" />
                    {selectedBrand.name}
                  </span>
                  <span className={`channel-card__mode ${isSandbox ? 'is-sandbox' : 'is-live'}`.trim()}>
                    {isSandbox ? 'Sandbox' : 'Produção'}
                  </span>
                </header>

                <div className="channel-card__ident">
                  <span className="channel-card__orb" aria-hidden="true">
                    <Smartphone size={22} />
                  </span>
                  <div className="channel-card__ident-text">
                    <h2 className="channel-card__name">{channel.name}</h2>
                    <p className="channel-card__phone">{formatPhone(channel.phoneNumber)}</p>
                    <p className="channel-card__provider">{channelProviderLabel(channel.provider)}</p>
                  </div>
                </div>

                <div className={`channel-card__status channel-card__status--${channel.status}`}>
                  <div className="channel-card__status-head">
                    <span className={`channel-card__signal channel-card__signal--${channel.status}`} aria-hidden="true">
                      {channel.status === 'CONNECTED' ? (
                        <Wifi size={15} />
                      ) : channel.status === 'CONNECTING' ? (
                        <Loader2 size={15} className="is-spinning" />
                      ) : (
                        <WifiOff size={15} />
                      )}
                    </span>
                    <div>
                      <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span>
                      <p className="channel-card__status-hint">{statusMeta.hint}</p>
                    </div>
                  </div>
                </div>

                <dl className="channel-card__facts">
                  <div>
                    <dt>Provedor</dt>
                    <dd>{channelProviderLabel(channel.provider)}</dd>
                  </div>
                  <div>
                    <dt>Modo</dt>
                    <dd>{isSandbox ? 'Sandbox (simulado)' : 'Produção (credenciais no servidor)'}</dd>
                  </div>
                  {channel.externalPhoneNumberId ? (
                    <div>
                      <dt>ID externo do número</dt>
                      <dd className="mono" title="Identificador público do número no provedor">
                        {maskExternalId(channel.externalPhoneNumberId)}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Última sincronização</dt>
                    <dd title={lastSync ? formatDateTime(lastSync) : undefined}>
                      {lastSync ? formatRelative(lastSync) : formatRelative(channel.updatedAt)}
                    </dd>
                  </div>
                </dl>

                {canManage ? (
                  <footer className="channel-card__actions">
                    {channel.status === 'CONNECTED' ? (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm channel-card__danger"
                        onClick={() => setDisconnectTarget(channel)}
                        disabled={busy}
                      >
                        {busy ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Unplug size={14} aria-hidden="true" />}
                        Desconectar
                      </button>
                    ) : channel.status === 'CONNECTING' ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => void updateStatus(channel, 'DISCONNECTED')}
                          disabled={busy}
                        >
                          {busy ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Unplug size={14} aria-hidden="true" />}
                          Cancelar conexão
                        </button>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => void updateStatus(channel, 'CONNECTED')}
                          disabled={busy}
                        >
                          {busy ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <PlugZap size={14} aria-hidden="true" />}
                          Marcar como conectado
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => void updateStatus(channel, 'CONNECTED')}
                        disabled={busy}
                      >
                        {busy ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <PlugZap size={14} aria-hidden="true" />}
                        {busy ? 'Conectando…' : 'Conectar canal'}
                      </button>
                    )}
                  </footer>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <section className="channels-guide" aria-label="Como funcionam as conexões dos canais">
        <header className="channels-guide__head">
          <p className="kicker">Infraestrutura segura</p>
          <h2 className="channels-guide__title">Como o Orbe fala com o WhatsApp</h2>
        </header>
        <div className="channels-guide__grid">
          <article className="channels-guide__card">
            <span className="channels-guide__icon channels-guide__icon--brand">
              <KeyRound size={18} aria-hidden="true" />
            </span>
            <h3>Credenciais só no servidor</h3>
            <p>
              Tokens da Meta Cloud API e de gateways ficam em variáveis de ambiente do backend. O navegador nunca recebe
              segredos: vê apenas status, número e modo do canal.
            </p>
          </article>
          <article className="channels-guide__card">
            <span className="channels-guide__icon channels-guide__icon--info">
              <Server size={18} aria-hidden="true" />
            </span>
            <h3>Sandbox para treinar</h3>
            <p>
              Sem credenciais configuradas, o canal opera em sandbox: as mensagens recebem um identificador simulado e o
              fluxo completo de atendimento funciona para o time praticar.
            </p>
          </article>
          <article className="channels-guide__card">
            <span className="channels-guide__icon channels-guide__icon--success">
              <Webhook size={18} aria-hidden="true" />
            </span>
            <h3>Webhook idempotente</h3>
            <p>
              O recebimento acontece em <code>/api/webhooks/whatsapp</code>, com validação de assinatura e deduplicação por
              identificador externo — reenvios do provedor não duplicam mensagens.
            </p>
          </article>
        </div>
        <p className="channels-guide__foot">
          <CircleCheck size={13} aria-hidden="true" />
          Envio externo exige canal conectado e conversa aberta. Notas internas continuam disponíveis mesmo com o canal
          desconectado.
        </p>
      </section>

      <Modal
        open={Boolean(disconnectTarget)}
        onClose={() => {
          if (!busyId) setDisconnectTarget(null);
        }}
        title="Desconectar canal?"
        kicker="Confirmação"
        subtitle={
          disconnectTarget
            ? `“${disconnectTarget.name}” deixará de enviar e receber mensagens até ser reconectado.`
            : undefined
        }
        size="sm"
        locked={Boolean(busyId)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDisconnectTarget(null)} disabled={Boolean(busyId)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                if (disconnectTarget) void updateStatus(disconnectTarget, 'DISCONNECTED');
              }}
              disabled={Boolean(busyId)}
            >
              {busyId ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Unplug size={15} aria-hidden="true" />}
              {busyId ? 'Desconectando…' : 'Desconectar canal'}
            </button>
          </>
        }
      >
        <div className="channel-disconnect">
          <div className="note-banner note-banner--warning">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>
              <strong>O envio externo será bloqueado imediatamente.</strong> A equipe ainda poderá registrar notas internas e
              consultar o histórico, mas mensagens para clientes falharão até o canal voltar a conectar.
            </span>
          </div>
          <p className="context-hint">
            Você pode reconectar quando quiser neste mesmo painel. A alteração fica registrada na auditoria com o seu
            usuário e o horário.
          </p>
        </div>
      </Modal>
    </div>
  );
}
