'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, MessagesSquare, RefreshCw, Radio, BellRing, Wifi } from 'lucide-react';
import { TowerColumn, TowerColumnSkeleton } from '@/components/control-tower/tower-column';
import { useAuth } from '@/hooks/use-auth';
import { useSocketEvent } from '@/hooks/use-socket';
import { useToast } from '@/hooks/use-toast';
import { formatTime } from '@/lib/format';
import { channelsService } from '@/services/channels.service';
import { conversationsService } from '@/services/conversations.service';
import { getErrorMessage } from '@/services/api';
import type { Channel, ConversationSummary } from '@/types';

export default function ControlTowerPage() {
  const { user, brands } = useAuth();
  const toast = useToast();

  const [byBrand, setByBrand] = useState<Record<string, ConversationSummary[]>>({});
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [pulseIds, setPulseIds] = useState<Record<string, boolean>>({});
  const [alerts, setAlerts] = useState<Record<string, boolean>>({});

  const loadedRef = useRef(false);
  const pulseTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const alertTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const refreshTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const brandKey = useMemo(() => brands.map((brand) => brand.id).join('|'), [brands]);

  const loadAll = useCallback(
    async (mode: 'initial' | 'manual' | 'silent') => {
      if (brands.length === 0) {
        setLoading(false);
        return;
      }
      if (mode === 'manual') setRefreshing(true);
      if (!loadedRef.current) setLoading(true);

      const [channelResult, ...convResults] = await Promise.allSettled([
        channelsService.list(),
        ...brands.map((brand) => conversationsService.list(brand.id)),
      ]);

      let failures = 0;
      const fresh: Record<string, ConversationSummary[]> = {};
      brands.forEach((brand, index) => {
        const result = convResults[index];
        if (result?.status === 'fulfilled') fresh[brand.id] = result.value;
        else failures += 1;
      });

      setByBrand((previous) => ({ ...previous, ...fresh }));

      if (channelResult.status === 'fulfilled') {
        setChannels(channelResult.value);
      }

      if (failures === brands.length) {
        setError('Não foi possível carregar as conversas agora. Verifique a conexão com a API e tente novamente.');
      } else if (failures > 0 || channelResult.status === 'rejected') {
        setError('Alguns painéis não puderam ser atualizados. Os dados exibidos podem estar desatualizados.');
      } else {
        setError(null);
      }

      setLastSync(new Date());
      loadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    },
    [brands],
  );

  useEffect(() => {
    if (!brandKey) return;
    void loadAll(loadedRef.current ? 'silent' : 'initial');
  }, [brandKey, loadAll]);

  // Limpa timers pendentes ao sair da Torre de Controle.
  useEffect(
    () => () => {
      Object.values(pulseTimers.current).forEach(clearTimeout);
      Object.values(alertTimers.current).forEach(clearTimeout);
      Object.values(refreshTimers.current).forEach(clearTimeout);
    },
    [],
  );

  const markPulse = useCallback((conversationId: string) => {
    setPulseIds((previous) => ({ ...previous, [conversationId]: true }));
    const existing = pulseTimers.current[conversationId];
    if (existing) clearTimeout(existing);
    pulseTimers.current[conversationId] = setTimeout(() => {
      setPulseIds((previous) => {
        if (!previous[conversationId]) return previous;
        const next = { ...previous };
        delete next[conversationId];
        return next;
      });
      delete pulseTimers.current[conversationId];
    }, 1400);
  }, []);

  const markAlert = useCallback((brandId: string) => {
    setAlerts((previous) => ({ ...previous, [brandId]: true }));
    const existing = alertTimers.current[brandId];
    if (existing) clearTimeout(existing);
    alertTimers.current[brandId] = setTimeout(() => {
      setAlerts((previous) => {
        if (!previous[brandId]) return previous;
        const next = { ...previous };
        delete next[brandId];
        return next;
      });
      delete alertTimers.current[brandId];
    }, 2200);
  }, []);

  /** Busca a lista completa de uma marca (usado quando chega mensagem de conversa nova ou some card). */
  const queueBrandRefresh = useCallback((brandId: string) => {
    if (refreshTimers.current[brandId]) return;
    refreshTimers.current[brandId] = setTimeout(() => {
      delete refreshTimers.current[brandId];
      conversationsService
        .list(brandId)
        .then((list) => {
          setByBrand((previous) => ({ ...previous, [brandId]: list }));
          setLastSync(new Date());
        })
        .catch(() => undefined);
    }, 320);
  }, []);

  // ── Tempo real (Socket.IO / salas por marca) ───────────────────────────────
  useSocketEvent('message:new', (payload) => {
    const { brandId, conversationId, message } = payload;
    markPulse(conversationId);

    const inbound = message.senderType === 'CONTACT' && !message.isInternalNote;
    if (inbound) markAlert(brandId);

    let found = true;
    setByBrand((previous) => {
      const list = previous[brandId];
      if (!list) {
        found = false;
        return previous;
      }
      const index = list.findIndex((item) => item.id === conversationId);
      if (index === -1) {
        found = false;
        return previous;
      }
      const current = list[index]!;
      const updated: ConversationSummary = {
        ...current,
        lastMessageAt: message.createdAt,
        lastMessage: {
          body: message.body,
          senderType: message.senderType,
          messageType: message.messageType,
          isInternalNote: message.isInternalNote,
          createdAt: message.createdAt,
        },
        unreadCount: inbound ? current.unreadCount + 1 : current.unreadCount,
      };
      return { ...previous, [brandId]: [updated, ...list.filter((item) => item.id !== conversationId)] };
    });

    if (!found) queueBrandRefresh(brandId);
  });

  useSocketEvent('conversation:updated', (payload) => {
    const { brandId, conversationId, conversation } = payload;
    if (!conversation) {
      queueBrandRefresh(brandId);
      return;
    }
    let knownBrand = true;
    setByBrand((previous) => {
      const list = previous[brandId];
      if (!list) {
        knownBrand = false;
        return previous;
      }
      const exists = list.some((item) => item.id === conversationId);
      const nextList = exists
        ? list.map((item) => (item.id === conversationId ? conversation : item))
        : [conversation, ...list];
      return { ...previous, [brandId]: nextList };
    });
    if (!knownBrand) queueBrandRefresh(brandId);
  });

  useSocketEvent('channel:updated', (payload) => {
    const updated = payload.channel;
    setChannels((previous) => {
      const exists = previous.some((channel) => channel.id === updated.id);
      return exists ? previous.map((channel) => (channel.id === updated.id ? updated : channel)) : [...previous, updated];
    });
  });

  const handleRefresh = async () => {
    if (refreshing) return;
    await loadAll('manual');
    toast.info('Painéis sincronizados', 'As conversas e os canais foram atualizados agora.');
  };

  const allConversations = useMemo(() => Object.values(byBrand).flat(), [byBrand]);
  const totalUnread = useMemo(() => allConversations.reduce((sum, item) => sum + item.unreadCount, 0), [allConversations]);
  const connectedChannels = channels.filter((channel) => channel.status === 'CONNECTED').length;
  const showSkeletons = brands.length === 0;

  if (!user) return null;

  return (
    <div className="control-tower">
      <header className="tower-head">
        <div className="tower-head__main">
          <p className="tower-head__kicker">
            <span className="live-dot" aria-hidden="true" />
            Visão ao vivo
            <span className="tower-head__kicker-sep" aria-hidden="true" />
            <span className="tower-head__kicker-muted">Quatro operações, um só ritmo</span>
          </p>
          <h1 className="tower-head__title display">
            Quatro marcas. Uma só <em>órbita</em>.
          </h1>
        </div>

        <div className="tower-head__side">
          <div className="tower-head__metrics" aria-label="Resumo da operação">
            <span className="tower-metric">
              <MessagesSquare size={14} aria-hidden="true" />
              <strong>{allConversations.length}</strong> conversas
            </span>
            <span className={`tower-metric ${totalUnread > 0 ? 'tower-metric--attention' : ''}`.trim()}>
              <BellRing size={14} aria-hidden="true" />
              <strong>{totalUnread}</strong> não {totalUnread === 1 ? 'lida' : 'lidas'}
            </span>
            <span className="tower-metric">
              {connectedChannels > 0 ? <Wifi size={14} aria-hidden="true" /> : <Radio size={14} aria-hidden="true" />}
              <strong>
                {connectedChannels}/{channels.length || '—'}
              </strong>{' '}
              canais online
            </span>
          </div>
          <div className="tower-head__sync">
            <span className="tower-head__sync-label">
              {lastSync ? `Sincronizado às ${formatTime(lastSync)}` : 'Sincronizando painéis…'}
            </span>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              title="Atualizar conversas e canais"
            >
              <RefreshCw size={14} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
              {refreshing ? 'Atualizando…' : 'Atualizar'}
            </button>
          </div>
        </div>
      </header>

      {error ? (
        <div className="tower-error note-banner note-banner--warning" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            <strong>Atenção:</strong> {error}
          </span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleRefresh} disabled={refreshing}>
            Tentar novamente
          </button>
        </div>
      ) : null}

      <div className="tower-grid-wrap" aria-busy={loading || refreshing}>
        <div className="control-tower-grid">
          {showSkeletons
            ? [0, 1, 2, 3].map((index) => <TowerColumnSkeleton key={index} index={index} />)
            : brands.map((brand, index) => (
                <TowerColumn
                  key={brand.id}
                  brand={brand}
                  index={index}
                  conversations={byBrand[brand.id] ?? []}
                  channels={channels.filter((channel) => channel.brandId === brand.id)}
                  currentUserId={user.id}
                  loading={loading}
                  pulseIds={pulseIds}
                  alert={Boolean(alerts[brand.id])}
                />
              ))}
        </div>
      </div>
    </div>
  );
}
