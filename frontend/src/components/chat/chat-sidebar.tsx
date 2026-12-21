'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { ArrowLeft, Bot, Inbox, Search, Sparkles, X } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { brandAccentStyle, brandStyle } from '@/lib/brand';
import { formatListTime, formatPhone, truncate } from '@/lib/format';
import type { BrandLite, ConversationSummary } from '@/types';

interface ChatSidebarProps {
  brand: BrandLite;
  conversations: ConversationSummary[];
  activeConversationId: string;
  loading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  open: boolean;
  onClose: () => void;
}

function previewText(conversation: ConversationSummary): { prefix: string; text: string } {
  const message = conversation.lastMessage;
  if (!message) return { prefix: '', text: 'Sem mensagens' };
  const body = message.body?.trim() || `[${message.messageType.toLowerCase()}]`;
  if (message.isInternalNote) return { prefix: 'Nota:', text: truncate(body, 80) };
  if (message.senderType === 'USER') return { prefix: 'Você:', text: truncate(body, 80) };
  if (message.senderType === 'AI') return { prefix: 'IA:', text: truncate(body, 80) };
  return { prefix: '', text: truncate(body, 80) };
}

export function ChatSidebar({
  brand,
  conversations,
  activeConversationId,
  loading,
  search,
  onSearchChange,
  open,
  onClose,
}: ChatSidebarProps) {
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sorted = [...conversations].sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
    );
    if (!query) return sorted;
    const digits = query.replace(/\D/g, '');
    return sorted.filter((item) => {
      const haystack = `${item.contact.name} ${item.contact.phone} ${item.lastMessage?.body ?? ''} ${item.contact.tags.join(' ')}`.toLowerCase();
      if (haystack.includes(query)) return true;
      return digits.length >= 3 && item.contact.phone.replace(/\D/g, '').includes(digits);
    });
  }, [conversations, search]);

  const unreadTotal = useMemo(() => conversations.reduce((sum, item) => sum + item.unreadCount, 0), [conversations]);

  return (
    <aside className={`chat-sidebar ${open ? 'is-open' : ''}`.trim()} aria-label={`Conversas de ${brand.name}`}>
      <div className="chat-sidebar__head">
        <div className="chat-sidebar__nav">
          <Link href="/control-tower" className="chat-sidebar__back" onClick={onClose}>
            <ArrowLeft size={14} aria-hidden="true" />
            Torre de Controle
          </Link>
          <button type="button" className="icon-btn icon-btn--sm chat-sidebar__close" onClick={onClose} aria-label="Fechar lista de conversas">
            <X size={16} />
          </button>
        </div>

        <div className="chat-sidebar__brand" style={brandAccentStyle(brand.theme.primary)}>
          <span className="chat-sidebar__brand-orb" aria-hidden="true">
            <OrbitalMark size={23} />
          </span>
          <div className="chat-sidebar__brand-text">
            <p className="kicker">Modo Foco</p>
            <h2 className="chat-sidebar__brand-name">{brand.name}</h2>
          </div>
        </div>

        <p className="chat-sidebar__caption">
          <span className="live-dot" aria-hidden="true" />
          {conversations.length} {conversations.length === 1 ? 'conversa' : 'conversas'} nesta marca
          {unreadTotal > 0 ? ` · ${unreadTotal} não ${unreadTotal === 1 ? 'lida' : 'lidas'}` : ' · tudo em dia'}
        </p>

        <div className="search-box chat-sidebar__search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="input"
            placeholder="Buscar contato, telefone ou mensagem"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            aria-label="Buscar conversas nesta marca"
          />
        </div>
      </div>

      <div className="chat-sidebar__list">
        {loading && conversations.length === 0 ? (
          <div className="chat-sidebar__skeletons" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="chat-conv chat-conv--skeleton">
                <span className="skeleton" style={{ width: 34, height: 34, borderRadius: '50%' }} />
                <div style={{ flex: 1, display: 'grid', gap: 6 }}>
                  <span className="skeleton" style={{ width: '62%', height: 10 }} />
                  <span className="skeleton" style={{ width: '88%', height: 9 }} />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="chat-sidebar__empty">
            <Inbox size={22} aria-hidden="true" />
            <p>{search.trim() ? 'Nenhuma conversa encontrada' : 'Nenhuma conversa nesta marca'}</p>
            <span>{search.trim() ? 'Tente outro nome, telefone ou trecho de mensagem.' : 'Assim que um cliente iniciar o atendimento, a conversa aparece aqui.'}</span>
            {search.trim() ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => onSearchChange('')}>
                Limpar busca
              </button>
            ) : null}
          </div>
        ) : (
          <div className="chat-sidebar__items">
            {filtered.map((conversation) => {
              const active = conversation.id === activeConversationId;
              const unread = conversation.unreadCount > 0 && !active;
              const preview = previewText(conversation);
              return (
                <Link
                  key={conversation.id}
                  href={`/brands/${brand.slug}/chat/${conversation.id}`}
                  className={`chat-conv ${active ? 'is-active' : ''} ${unread ? 'is-unread' : ''}`.trim()}
                  style={brandStyle(brand.theme)}
                  aria-current={active ? 'page' : undefined}
                  onClick={onClose}
                >
                  <Avatar name={conversation.contact.name} size="sm" tone="accent" accent={brand.theme.primary} />
                  <span className="chat-conv__body">
                    <span className="chat-conv__top">
                      <span className="chat-conv__name">{conversation.contact.name}</span>
                      <time className="chat-conv__time" dateTime={conversation.lastMessageAt}>
                        {formatListTime(conversation.lastMessageAt)}
                      </time>
                    </span>
                    <span className="chat-conv__preview">
                      {preview.prefix ? <strong>{preview.prefix} </strong> : null}
                      {preview.text}
                    </span>
                    <span className="chat-conv__meta">
                      {conversation.stage ? (
                        <span className="chat-conv__stage">
                          <span style={{ background: conversation.stage.color }} aria-hidden="true" />
                          {conversation.stage.name}
                        </span>
                      ) : (
                        <span className="chat-conv__stage chat-conv__stage--muted">{formatPhone(conversation.contact.phone)}</span>
                      )}
                      {conversation.aiMode === 'AUTO' ? (
                        <span className="chat-conv__ai chat-conv__ai--auto" title="IA em modo automático">
                          <Bot size={10} aria-hidden="true" />
                          IA
                        </span>
                      ) : conversation.aiMode === 'COPILOT' ? (
                        <span className="chat-conv__ai" title="IA como copiloto">
                          <Sparkles size={10} aria-hidden="true" />
                          Copiloto
                        </span>
                      ) : null}
                      {unread ? <span className="chat-conv__unread">{conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}</span> : null}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
