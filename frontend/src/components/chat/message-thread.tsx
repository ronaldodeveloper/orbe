'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  Download,
  FileText,
  Headphones,
  Image as ImageIcon,
  Lock,
  Play,
  Sparkles,
  StickyNote,
  Video,
  Inbox,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { resolveMediaUrl } from '@/services/api';
import { formatDayLabel, formatFullDate, formatTime } from '@/lib/format';
import type { Message } from '@/types';

interface MessageThreadProps {
  messages: Message[];
  conversationId: string;
  contactName: string;
  brandName: string;
  brandPrimary: string;
}

function MessageMedia({ message }: { message: Message }) {
  const url = resolveMediaUrl(message.mediaUrl);

  if (message.messageType === 'IMAGE') {
    if (!url) {
      return (
        <div className="msg-media__placeholder">
          <ImageIcon size={18} aria-hidden="true" />
          <span>Imagem indisponível neste ambiente</span>
        </div>
      );
    }
    return <img src={url} alt={`Imagem enviada${message.body ? `: ${message.body}` : ''}`} className="msg-media__image" loading="lazy" />;
  }

  if (message.messageType === 'AUDIO') {
    if (!url) {
      return (
        <div className="msg-media__placeholder">
          <Headphones size={18} aria-hidden="true" />
          <span>Áudio indisponível neste ambiente</span>
        </div>
      );
    }
    return (
      <div className="msg-media__audio">
        <span className="msg-media__audio-icon" aria-hidden="true">
          <Play size={15} />
        </span>
        <audio controls preload="none" src={url} className="msg-media__audio-player" />
      </div>
    );
  }

  if (message.messageType === 'VIDEO') {
    if (!url) {
      return (
        <div className="msg-media__placeholder">
          <Video size={18} aria-hidden="true" />
          <span>Vídeo indisponível neste ambiente</span>
        </div>
      );
    }
    return <video controls preload="metadata" src={url} className="msg-media__video" />;
  }

  if (message.messageType === 'DOCUMENT' || message.messageType === 'TEMPLATE') {
    if (!url) {
      return (
        <div className="msg-media__placeholder">
          <FileText size={18} aria-hidden="true" />
          <span>{message.messageType === 'TEMPLATE' ? 'Template aprovado' : 'Documento indisponível'}</span>
        </div>
      );
    }
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="msg-doc">
        <span className="msg-doc__icon" aria-hidden="true">
          <FileText size={17} />
        </span>
        <span className="msg-doc__text">
          <strong>{message.body?.trim() || 'Documento'}</strong>
          <small>Abrir arquivo</small>
        </span>
        <Download size={15} aria-hidden="true" />
      </a>
    );
  }

  return null;
}

export function MessageThread({ messages, conversationId, contactName, brandName, brandPrimary }: MessageThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const previousCountRef = useRef(0);
  const previousConversationRef = useRef(conversationId);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(false);

  const sorted = useMemo(
    () => [...messages].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [messages],
  );

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const conversationChanged = previousConversationRef.current !== conversationId;
    if (conversationChanged) {
      previousConversationRef.current = conversationId;
      previousCountRef.current = sorted.length;
      atBottomRef.current = true;
      setAtBottom(true);
      setUnseen(false);
      element.scrollTop = element.scrollHeight;
      return;
    }

    if (sorted.length > previousCountRef.current) {
      const last = sorted[sorted.length - 1];
      const forced = Boolean(last && last.senderType !== 'CONTACT');
      if (atBottomRef.current || forced) {
        element.scrollTo({ top: element.scrollHeight, behavior: previousCountRef.current === 0 ? 'auto' : 'smooth' });
        setUnseen(false);
      } else {
        setUnseen(true);
      }
    }
    previousCountRef.current = sorted.length;
  }, [sorted, conversationId]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
    atBottomRef.current = nearBottom;
    setAtBottom(nearBottom);
    if (nearBottom) setUnseen(false);
  };

  const scrollToBottom = () => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    atBottomRef.current = true;
    setAtBottom(true);
    setUnseen(false);
  };

  return (
    <div className="msg-thread-wrap">
      <div className="msg-thread" ref={scrollRef} onScroll={handleScroll} role="log" aria-label="Histórico de mensagens" aria-live="polite">
        {sorted.length === 0 ? (
          <div className="msg-empty">
            <span className="msg-empty__icon" aria-hidden="true">
              <Inbox size={24} />
            </span>
            <p className="msg-empty__title">Nenhuma mensagem por enquanto</p>
            <p className="msg-empty__text">
              Envie a primeira mensagem para {contactName} ou registre uma nota interna para orientar o time.
            </p>
          </div>
        ) : (
          sorted.map((message, index) => {
            const previous = index > 0 ? sorted[index - 1] : undefined;
            const currentDate = new Date(message.createdAt);
            const previousDate = previous ? new Date(previous.createdAt) : null;
            const newDay =
              !previousDate ||
              currentDate.getFullYear() !== previousDate.getFullYear() ||
              currentDate.getMonth() !== previousDate.getMonth() ||
              currentDate.getDate() !== previousDate.getDate();

            const sameSenderAsPrevious =
              Boolean(previous) &&
              previous?.senderType === message.senderType &&
              previous?.senderUserId === message.senderUserId &&
              previous?.isInternalNote === message.isInternalNote &&
              !newDay &&
              currentDate.getTime() - new Date(previous!.createdAt).getTime() < 5 * 60_000;

            const showMeta = !sameSenderAsPrevious;
            const time = formatTime(message.createdAt);

            const daySeparator = newDay ? (
              <div className="message-day" key={`day-${message.conversationId}-${message.id}`}>
                <span className="message-day__line" aria-hidden="true" />
                <span className="message-day__pill" title={formatFullDate(message.createdAt)}>
                  {formatDayLabel(message.createdAt)}
                </span>
                <span className="message-day__line" aria-hidden="true" />
              </div>
            ) : null;

            let node;

            if (message.senderType === 'SYSTEM') {
              node = (
                <div className="msg-system" key={message.id}>
                  <span>{message.body || 'Evento do sistema'}</span>
                  <time dateTime={message.createdAt}>{time}</time>
                </div>
              );
            } else if (message.isInternalNote) {
              node = (
                <div className={`msg-note ${!showMeta ? 'is-continuation' : ''}`.trim()} key={message.id}>
                  <div className="msg-note__head">
                    <span className="msg-note__tag">
                      <Lock size={11} aria-hidden="true" />
                      Nota interna
                    </span>
                    <span className="msg-note__who">{message.senderName ?? 'Equipe'}</span>
                    <time dateTime={message.createdAt}>{time}</time>
                  </div>
                  <p className="msg-note__text">{message.body}</p>
                  <span className="msg-note__foot">
                    <StickyNote size={11} aria-hidden="true" /> Visível apenas para a equipe — o cliente não recebe esta nota.
                  </span>
                </div>
              );
            } else if (message.senderType === 'CONTACT') {
              node = (
                <div className={`msg-row msg-row--in ${!showMeta ? 'is-continuation' : ''}`.trim()} key={message.id}>
                  <div className="msg-row__avatar">
                    {showMeta ? <Avatar name={contactName} size="xs" tone="accent" accent={brandPrimary} /> : null}
                  </div>
                  <div className="msg-row__content">
                    {showMeta ? (
                      <div className="msg-meta msg-meta--in">
                        <span className="msg-meta__who">{contactName.split(' ')[0]}</span>
                        <time dateTime={message.createdAt}>{time}</time>
                      </div>
                    ) : null}
                    <div className="msg-bubble msg-bubble--in">
                      {message.messageType !== 'TEXT' ? <MessageMedia message={message} /> : null}
                      {(message.messageType === 'TEXT' || (message.messageType !== 'DOCUMENT' && Boolean(message.body?.trim()))) ? (
                        <p className="msg-bubble__text">{message.body || 'Mensagem vazia'}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            } else if (message.senderType === 'AI') {
              node = (
                <div className={`msg-row msg-row--out msg-row--ai ${!showMeta ? 'is-continuation' : ''}`.trim()} key={message.id}>
                  <div className="msg-row__content">
                    {showMeta ? (
                      <div className="msg-meta msg-meta--out msg-meta--ai">
                        <Sparkles size={11} aria-hidden="true" />
                        <span className="msg-meta__who">Copiloto IA · {brandName}</span>
                        <time dateTime={message.createdAt}>{time}</time>
                      </div>
                    ) : null}
                    <div className="msg-bubble msg-bubble--ai">
                      {message.messageType !== 'TEXT' ? <MessageMedia message={message} /> : null}
                      {(message.messageType === 'TEXT' || (message.messageType !== 'DOCUMENT' && Boolean(message.body?.trim()))) ? (
                        <p className="msg-bubble__text">{message.body || 'Mensagem vazia'}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            } else {
              node = (
                <div className={`msg-row msg-row--out ${!showMeta ? 'is-continuation' : ''}`.trim()} key={message.id}>
                  <div className="msg-row__content">
                    {showMeta ? (
                      <div className="msg-meta msg-meta--out">
                        <span className="msg-meta__who">{message.senderName ?? 'Você'}</span>
                        <time dateTime={message.createdAt}>{time}</time>
                      </div>
                    ) : null}
                    <div className="msg-bubble msg-bubble--out">
                      {message.messageType !== 'TEXT' ? <MessageMedia message={message} /> : null}
                      {(message.messageType === 'TEXT' || (message.messageType !== 'DOCUMENT' && Boolean(message.body?.trim()))) ? (
                        <p className="msg-bubble__text">{message.body || 'Mensagem vazia'}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={message.id} className="msg-fragment">
                {daySeparator}
                {node}
              </div>
            );
          })
        )}
        <div className="msg-thread__end" aria-hidden="true" />
      </div>

      {!atBottom || unseen ? (
        <button type="button" className="msg-jump" onClick={scrollToBottom}>
          {unseen ? (
            <>
              <span className="live-dot" aria-hidden="true" />
              Novas mensagens
            </>
          ) : (
            <>Ir para o fim</>
          )}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

// Ícones auxiliares mantidos fora do bundle principal quando não usados.
export const _threadIcons = { Bot };
