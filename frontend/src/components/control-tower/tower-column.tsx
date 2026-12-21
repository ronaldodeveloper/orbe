'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCheck,
  Columns3,
  Inbox,
  MessageSquareText,
  Sparkles,
  Wifi,
  WifiOff,
  Clock,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { brandStyle } from '@/lib/brand';
import { formatCurrency, formatListTime, formatPhone, truncate } from '@/lib/format';
import type { Brand, Channel, ChannelStatus, ConversationSummary, LastMessagePreview } from '@/types';

type TowerFilter = 'all' | 'unread' | 'mine' | 'ai';

const EMPTY_COPY: Record<TowerFilter, { title: string; description: string }> = {
  all: { title: 'Nenhuma conversa por aqui', description: 'Quando um cliente iniciar o atendimento, a conversa aparece nesta coluna em tempo real.' },
  unread: { title: 'Tudo em dia', description: 'Nenhuma conversa com mensagens não lidas nesta marca.' },
  mine: { title: 'Nada atribuído a você', description: 'Use o filtro “Todos” para ver a fila geral ou abra uma conversa e assuma o atendimento.' },
  ai: { title: 'Ninguém aguardando IA', description: 'Nenhuma conversa com a última mensagem do cliente e IA ativa neste momento.' },
};

const STATUS_SHORT: Record<ChannelStatus, string> = {
  CONNECTED: 'Conectado',
  CONNECTING: 'Conectando',
  DISCONNECTED: 'Desconectado',
  ERROR: 'Erro',
};

function channelShortName(name: string): string {
  const parts = name.split('·');
  return (parts.length > 1 ? parts[parts.length - 1] : name).trim();
}

function previewInfo(message: LastMessagePreview | null): { prefix: string | null; text: string; tone: string } {
  if (!message) return { prefix: null, text: 'Sem mensagens ainda', tone: 'muted' };
  const mediaLabel: Record<string, string> = {
    IMAGE: 'Imagem',
    AUDIO: 'Áudio',
    VIDEO: 'Vídeo',
    DOCUMENT: 'Documento',
    TEMPLATE: 'Template',
  };
  const media = message.messageType !== 'TEXT' ? mediaLabel[message.messageType] ?? 'Mídia' : null;
  const body = message.body?.trim();
  const content = media && !body ? `[${media}]` : media && body ? `[${media}] ${body}` : body || 'Mensagem vazia';

  if (message.isInternalNote) return { prefix: 'Nota', text: truncate(content, 120), tone: 'note' };
  if (message.senderType === 'USER') return { prefix: 'Você', text: truncate(content, 120), tone: 'user' };
  if (message.senderType === 'AI') return { prefix: 'IA', text: truncate(content, 120), tone: 'ai' };
  if (message.senderType === 'SYSTEM') return { prefix: 'Sistema', text: truncate(content, 120), tone: 'muted' };
  return { prefix: null, text: truncate(content, 120), tone: 'contact' };
}

interface ConversationCardProps {
  conversation: ConversationSummary;
  brand: Brand;
  currentUserId: string;
  pulsing: boolean;
}

function ConversationCard({ conversation, brand, currentUserId, pulsing }: ConversationCardProps) {
  const unread = conversation.unreadCount > 0;
  const preview = previewInfo(conversation.lastMessage);
  const assignedToMe = conversation.assignedUserId === currentUserId;

  return (
    <Link
      href={`/brands/${brand.slug}/chat/${conversation.id}`}
      className={`lead-card ${unread ? 'is-unread' : ''} ${pulsing ? 'is-new' : ''}`.trim()}
      style={brandStyle(brand.theme)}
      aria-label={`Abrir conversa com ${conversation.contact.name}${unread ? `, ${conversation.unreadCount} não lidas` : ''}`}
    >
      <div className="lead-card__top">
        <Avatar name={conversation.contact.name} size="md" tone="accent" accent={brand.theme.primary} />
        <div className="lead-card__ident">
          <span className="lead-card__name">{conversation.contact.name}</span>
          <span className="lead-card__sub">
            {conversation.channel ? channelShortName(conversation.channel.name) : formatPhone(conversation.contact.phone)}
          </span>
        </div>
        <time className="lead-card__time" dateTime={conversation.lastMessageAt}>
          {formatListTime(conversation.lastMessageAt)}
        </time>
      </div>

      <p className={`lead-card__preview lead-card__preview--${preview.tone}`}>
        {preview.prefix ? <span className="lead-card__prefix">{preview.prefix}</span> : null}
        {preview.prefix ? <span className="lead-card__colon">:</span> : null} {preview.text}
      </p>

      <div className="lead-card__meta">
        {conversation.stage ? (
          <span className="lead-card__stage" title={`Etapa do funil: ${conversation.stage.name}`}>
            <span className="lead-card__stage-dot" style={{ background: conversation.stage.color }} aria-hidden="true" />
            {conversation.stage.name}
          </span>
        ) : (
          <span className="lead-card__stage lead-card__stage--muted">Sem etapa</span>
        )}

        <div className="lead-card__signals">
          {conversation.aiMode !== 'OFF' ? (
            <span
              className={`lead-card__ai lead-card__ai--${conversation.aiMode.toLowerCase()}`}
              title={conversation.aiMode === 'AUTO' ? 'IA em modo automático' : 'IA como copiloto'}
            >
              {conversation.aiMode === 'AUTO' ? <Bot size={11} aria-hidden="true" /> : <Sparkles size={11} aria-hidden="true" />}
              {conversation.aiMode === 'AUTO' ? 'IA 24h' : 'Copiloto'}
            </span>
          ) : null}
          {conversation.assignedUserId ? (
            <span
              className={`lead-card__assignee ${assignedToMe ? 'is-me' : ''}`.trim()}
              title={assignedToMe ? 'Atribuída a você' : `Atribuída a ${conversation.assignedUser?.name ?? 'outro atendente'}`}
            >
              {assignedToMe ? 'Você' : conversation.assignedUser?.name.split(' ')[0] ?? '—'}
            </span>
          ) : (
            <span className="lead-card__assignee lead-card__assignee--queue" title="Aguardando atribuição">
              Fila
            </span>
          )}
          {unread ? (
            <span className="lead-card__unread" aria-label={`${conversation.unreadCount} mensagens não lidas`}>
              {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

interface TowerColumnProps {
  brand: Brand;
  index: number;
  conversations: ConversationSummary[];
  channels: Channel[];
  currentUserId: string;
  loading: boolean;
  pulseIds: Record<string, boolean>;
  alert: boolean;
}

export function TowerColumn({ brand, index, conversations, channels, currentUserId, loading, pulseIds, alert }: TowerColumnProps) {
  const [filter, setFilter] = useState<TowerFilter>('all');

  const counts = useMemo(() => {
    const unread = conversations.filter((item) => item.unreadCount > 0).length;
    const mine = conversations.filter((item) => item.assignedUserId === currentUserId).length;
    const ai = conversations.filter(
      (item) => item.aiMode !== 'OFF' && item.lastMessage?.senderType === 'CONTACT' && !item.lastMessage.isInternalNote,
    ).length;
    return { all: conversations.length, unread, mine, ai };
  }, [conversations, currentUserId]);

  const filtered = useMemo(() => {
    const sorted = [...conversations].sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
    );
    switch (filter) {
      case 'unread':
        return sorted.filter((item) => item.unreadCount > 0);
      case 'mine':
        return sorted.filter((item) => item.assignedUserId === currentUserId);
      case 'ai':
        return sorted.filter(
          (item) => item.aiMode !== 'OFF' && item.lastMessage?.senderType === 'CONTACT' && !item.lastMessage.isInternalNote,
        );
      default:
        return sorted;
    }
  }, [conversations, filter, currentUserId]);

  const totalUnread = useMemo(() => conversations.reduce((sum, item) => sum + item.unreadCount, 0), [conversations]);
  const totalValue = useMemo(() => conversations.reduce((sum, item) => sum + (item.estimatedValue ?? 0), 0), [conversations]);
  const connectedCount = channels.filter((channel) => channel.status === 'CONNECTED').length;
  const openCount = conversations.filter((item) => item.status !== 'CLOSED').length;

  const tabs: Array<{ key: TowerFilter; label: string; count: number }> = [
    { key: 'all', label: 'Todos', count: counts.all },
    { key: 'unread', label: 'Não lidos', count: counts.unread },
    { key: 'mine', label: 'Meus', count: counts.mine },
    { key: 'ai', label: 'Aguardando IA', count: counts.ai },
  ];

  return (
    <section
      className={`brand-column ${alert ? 'is-alert' : ''}`.trim()}
      style={brandStyle(brand.theme)}
      data-brand={brand.slug}
      aria-label={`Coluna da marca ${brand.name}`}
    >
      {alert ? (
        <div className="brand-column__alert" role="status">
          <span className="live-dot" aria-hidden="true" />
          Nova mensagem agora
        </div>
      ) : null}

      <header className="brand-column__header">
        <div className="brand-column__header-main">
          <div className="brand-column__title-group">
            <p className="brand-column__kicker">
              Painel {String(index + 1).padStart(2, '0')} · {channels.length || '—'} {channels.length === 1 ? 'canal' : 'canais'}
            </p>
            <h2 className="brand-column__name">{brand.name}</h2>
          </div>
          <div className="brand-column__header-side">
            {totalUnread > 0 ? (
              <span className="brand-column__unread" title={`${totalUnread} mensagens não lidas`}>
                <strong>{totalUnread > 99 ? '99+' : totalUnread}</strong>
                <small>não {totalUnread === 1 ? 'lida' : 'lidas'}</small>
              </span>
            ) : (
              <span className="brand-column__clear">
                <CheckCheck size={13} aria-hidden="true" />
                Em dia
              </span>
            )}
          </div>
        </div>
        <div className="brand-column__header-foot">
          <span className="brand-column__stats">
            {conversations.length} {conversations.length === 1 ? 'conversa' : 'conversas'}
            {openCount !== conversations.length ? ` · ${openCount} em aberto` : ''}
            {totalValue > 0 ? ` · ${formatCurrency(totalValue)}` : ''}
          </span>
          <Link href={`/pipelines?brand=${brand.slug}`} className="brand-column__funnel" title={`Abrir o funil de ${brand.name}`}>
            <Columns3 size={12} aria-hidden="true" />
            Funil
            <ArrowUpRight size={12} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="brand-column__statusbar" aria-label={`Canais de WhatsApp de ${brand.name}`}>
        {channels.length === 0 && !loading ? (
          <span className="channel-chip channel-chip--DISCONNECTED" title="Nenhum canal configurado para esta marca">
            <WifiOff size={12} aria-hidden="true" />
            <span className="channel-chip__name">Sem canal</span>
          </span>
        ) : (
          channels.map((channel) => (
            <span
              key={channel.id}
              className={`channel-chip channel-chip--${channel.status}`}
              title={`${channel.name} · ${STATUS_SHORT[channel.status]} · ${formatPhone(channel.phoneNumber)}`}
            >
              {channel.status === 'CONNECTED' ? (
                <Wifi size={12} aria-hidden="true" />
              ) : channel.status === 'CONNECTING' ? (
                <Clock size={12} aria-hidden="true" />
              ) : (
                <WifiOff size={12} aria-hidden="true" />
              )}
              <span className="channel-chip__text">
                <span className="channel-chip__name">{channelShortName(channel.name)}</span>
                <span className="channel-chip__status">
                  <span className="channel-chip__dot" aria-hidden="true" />
                  {STATUS_SHORT[channel.status]}
                </span>
              </span>
            </span>
          ))
        )}
        {loading && channels.length === 0 ? (
          <>
            <span className="skeleton" style={{ height: 38, flex: 1, borderRadius: 11 }} />
            <span className="skeleton" style={{ height: 38, flex: 1, borderRadius: 11 }} />
          </>
        ) : null}
      </div>

      <div className="brand-column__filters" role="tablist" aria-label={`Filtros rápidos de ${brand.name}`}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            className={`filter-pill ${filter === tab.key ? 'is-active' : ''}`.trim()}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
            <span className="filter-pill__count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="brand-column__list" role="tabpanel">
        {loading && conversations.length === 0 ? (
          <div className="brand-column__skeletons" aria-hidden="true">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="lead-card lead-card--skeleton">
                <div className="lead-card__top">
                  <span className="skeleton" style={{ width: 36, height: 36, borderRadius: '50%' }} />
                  <div style={{ flex: 1, display: 'grid', gap: 7 }}>
                    <span className="skeleton" style={{ width: '62%', height: 11 }} />
                    <span className="skeleton" style={{ width: '40%', height: 9 }} />
                  </div>
                </div>
                <span className="skeleton" style={{ width: '94%', height: 10, marginTop: 12 }} />
                <span className="skeleton" style={{ width: '70%', height: 10, marginTop: 6 }} />
                <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
                  <span className="skeleton" style={{ width: 84, height: 20, borderRadius: 999 }} />
                  <span className="skeleton" style={{ width: 58, height: 20, borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="brand-column__empty">
            {filter === 'unread' || filter === 'ai' ? (
              <CheckCheck size={22} aria-hidden="true" />
            ) : (
              <Inbox size={22} aria-hidden="true" />
            )}
            <p className="brand-column__empty-title">{EMPTY_COPY[filter].title}</p>
            <p className="brand-column__empty-text">{EMPTY_COPY[filter].description}</p>
            {filter !== 'all' ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilter('all')}>
                <MessageSquareText size={13} aria-hidden="true" />
                Ver todas as conversas
              </button>
            ) : null}
          </div>
        ) : (
          <div className="brand-column__cards">
            {filtered.map((conversation) => (
              <ConversationCard
                key={conversation.id}
                conversation={conversation}
                brand={brand}
                currentUserId={currentUserId}
                pulsing={Boolean(pulseIds[conversation.id])}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Esqueleto exibido antes de as marcas serem carregadas pelo AuthProvider. */
export function TowerColumnSkeleton({ index }: { index: number }) {
  return (
    <section className="brand-column brand-column--skeleton" aria-hidden="true">
      <div className="brand-column__header brand-column__header--skeleton">
        <span className="skeleton" style={{ width: 96, height: 9, opacity: 0.5 }} />
        <span className="skeleton" style={{ width: 132, height: 28, marginTop: 12, opacity: 0.55 }} />
        <span className="skeleton" style={{ width: 74, height: 10, marginTop: 16, opacity: 0.4 }} />
      </div>
      <div className="brand-column__statusbar">
        <span className="skeleton" style={{ height: 38, flex: 1, borderRadius: 11 }} />
      </div>
      <div className="brand-column__filters">
        <span className="skeleton" style={{ width: 62, height: 26, borderRadius: 999 }} />
        <span className="skeleton" style={{ width: 86, height: 26, borderRadius: 999 }} />
        <span className="skeleton" style={{ width: 64, height: 26, borderRadius: 999 }} />
      </div>
      <div className="brand-column__list">
        <div className="brand-column__skeletons">
          {[0, 1, 2].map((item) => (
            <div key={`${index}-${item}`} className="lead-card lead-card--skeleton">
              <div className="lead-card__top">
                <span className="skeleton" style={{ width: 36, height: 36, borderRadius: '50%' }} />
                <div style={{ flex: 1, display: 'grid', gap: 7 }}>
                  <span className="skeleton" style={{ width: '60%', height: 11 }} />
                  <span className="skeleton" style={{ width: '38%', height: 9 }} />
                </div>
              </div>
              <span className="skeleton" style={{ width: '92%', height: 10, marginTop: 12 }} />
              <span className="skeleton" style={{ width: '68%', height: 10, marginTop: 6 }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
