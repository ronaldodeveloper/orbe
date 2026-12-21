'use client';

import {
  AlertTriangle,
  CornerDownLeft,
  FileText,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquareText,
  Paperclip,
  SendHorizontal,
  Sparkles,
  StickyNote,
  Video,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useToast } from '@/hooks/use-toast';
import { formatBytes, formatTime, truncate } from '@/lib/format';
import { getErrorMessage } from '@/services/api';
import { integrationsService } from '@/services/integrations.service';
import type { AiMode, ConversationDetail, MessageType, QuickReply, ReplySuggestion } from '@/types';

interface PendingAttachment {
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
  messageType: MessageType;
}

export interface OutgoingDraft {
  body: string;
  isInternalNote: boolean;
  messageType?: MessageType;
  mediaUrl?: string | null;
}

interface ComposerProps {
  conversation: ConversationDetail;
  channelConnected: boolean;
  channelName: string | null;
  quickReplies: QuickReply[];
  sending: boolean;
  aiLoading: boolean;
  suggestion: ReplySuggestion | null;
  onSend: (draft: OutgoingDraft) => Promise<boolean>;
  onRequestSuggestion: () => void;
  onDismissSuggestion: () => void;
  autoFocus?: boolean;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function messageTypeForMime(mime: string): MessageType {
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('audio/')) return 'AUDIO';
  if (mime.startsWith('video/')) return 'VIDEO';
  return 'DOCUMENT';
}

function attachmentIcon(type: MessageType) {
  if (type === 'IMAGE') return ImageIcon;
  if (type === 'AUDIO') return Headphones;
  if (type === 'VIDEO') return Video;
  return FileText;
}

const AI_MODE_LABEL: Record<AiMode, string> = {
  AUTO: 'Automático',
  COPILOT: 'Copiloto',
  OFF: 'Desligado',
};

export function Composer({
  conversation,
  channelConnected,
  channelName,
  quickReplies,
  sending,
  aiLoading,
  suggestion,
  onSend,
  onRequestSuggestion,
  onDismissSuggestion,
  autoFocus = false,
}: ComposerProps) {
  const toast = useToast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'message' | 'note'>('message');
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [quickIndex, setQuickIndex] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const isNote = mode === 'note';
  const isClosed = conversation.status === 'CLOSED';
  const externalBlocked = isClosed || !channelConnected;
  const aiOff = conversation.aiMode === 'OFF';
  const blockedForMode = !isNote && externalBlocked;

  // Sugestão de IA: ao chegar uma nova sugestão, o texto fica disponível no painel acima do campo.
  const [suggestionDismissedAt, setSuggestionDismissedAt] = useState<string | null>(null);
  const visibleSuggestion = suggestion && suggestionDismissedAt !== suggestion.generatedAt ? suggestion : null;

  useEffect(() => {
    setMode('message');
    setDraft('');
    setAttachment(null);
    setFormError(null);
    setShowQuickReplies(false);
    setSuggestionDismissedAt(null);
    if (autoFocus) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [conversation.id, autoFocus]);

  // Auto-redimensiona o textarea conforme o conteúdo.
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`;
  }, [draft]);

  const slashQuery = useMemo(() => {
    if (isNote) return null;
    const match = /^\/([^\s]*)$/.exec(draft);
    return match ? (match[1] ?? '').toLowerCase() : null;
  }, [draft, isNote]);

  const filteredQuickReplies = useMemo(() => {
    if (slashQuery === null) return [];
    return quickReplies.filter((reply) => {
      const shortcut = reply.shortcut.replace(/^\//, '').toLowerCase();
      return !slashQuery || shortcut.includes(slashQuery) || reply.content.toLowerCase().includes(slashQuery);
    });
  }, [quickReplies, slashQuery]);

  const quickOpen = !isNote && (slashQuery !== null || showQuickReplies) && filteredQuickReplies.length > 0;

  useEffect(() => {
    setQuickIndex(0);
  }, [slashQuery, showQuickReplies]);

  const applyQuickReply = (reply: QuickReply) => {
    setDraft(reply.content);
    setShowQuickReplies(false);
    setFormError(null);
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus();
      element.setSelectionRange(reply.content.length, reply.content.length);
    });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFormError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      const message = `O arquivo tem ${formatBytes(file.size)} e excede o limite de 10 MB.`;
      setFormError(message);
      toast.error('Arquivo muito grande', message);
      return;
    }
    if (isNote) {
      toast.info('Nota interna não aceita anexos', 'Troque para “Mensagem” para enviar arquivos pelo WhatsApp.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await integrationsService.uploadFile(file);
      const messageType = messageTypeForMime(uploaded.mimeType);
      setAttachment({ ...uploaded, messageType });
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (error) {
      toast.error('Não foi possível anexar o arquivo', getErrorMessage(error));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async () => {
    setFormError(null);
    const body = draft.trim();

    if (isNote) {
      if (!body) {
        setFormError('Escreva o conteúdo da nota interna antes de salvar.');
        textareaRef.current?.focus();
        return;
      }
      const ok = await onSend({ body, isInternalNote: true });
      if (ok) setDraft('');
      return;
    }

    if (blockedForMode) {
      setFormError(
        isClosed
          ? 'Esta conversa está encerrada. Reabra o atendimento para responder ao cliente.'
          : `O canal ${channelName ? `“${channelName}” ` : ''}não está conectado. Use uma nota interna para registrar o que precisa ser respondido depois.`,
      );
      return;
    }

    if (!body && !attachment) {
      setFormError('Escreva uma mensagem ou anexe um arquivo antes de enviar.');
      textareaRef.current?.focus();
      return;
    }

    const ok = await onSend({
      body: body || (attachment ? attachment.originalName : ''),
      isInternalNote: false,
      messageType: attachment ? attachment.messageType : 'TEXT',
      mediaUrl: attachment?.url ?? null,
    });
    if (ok) {
      setDraft('');
      setAttachment(null);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (quickOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setQuickIndex((index) => (index + 1) % filteredQuickReplies.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setQuickIndex((index) => (index - 1 + filteredQuickReplies.length) % filteredQuickReplies.length);
        return;
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault();
        const reply = filteredQuickReplies[quickIndex] ?? filteredQuickReplies[0];
        if (reply) applyQuickReply(reply);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowQuickReplies(false);
        if (slashQuery !== null && draft.startsWith('/')) setDraft('');
        return;
      }
    }

    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!sending && !uploading) void handleSend();
    }
  };

  const attachLabel = attachment ? attachment.originalName : 'Anexar arquivo';
  const AttachIcon = attachment ? attachmentIcon(attachment.messageType) : Paperclip;

  return (
    <div className={`composer ${isNote ? 'composer--note' : ''}`.trim()}>
      {visibleSuggestion ? (
        <div className="ai-suggestion" role="region" aria-label="Sugestão de resposta da IA">
          <div className="ai-suggestion__head">
            <span className="ai-suggestion__tag">
              {visibleSuggestion.source === 'AI' ? <Sparkles size={12} aria-hidden="true" /> : <Zap size={12} aria-hidden="true" />}
              {visibleSuggestion.source === 'AI' ? 'Sugestão da IA' : 'Sugestão do playbook'}
              <span className="ai-suggestion__model">{visibleSuggestion.model}</span>
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              onClick={() => {
                setSuggestionDismissedAt(visibleSuggestion.generatedAt);
                onDismissSuggestion();
              }}
              aria-label="Descartar sugestão"
              title="Descartar sugestão"
            >
              <X size={14} />
            </button>
          </div>
          <p className="ai-suggestion__text">{visibleSuggestion.suggestion}</p>
          {visibleSuggestion.handoffRecommended ? (
            <p className="ai-suggestion__handoff">
              <AlertTriangle size={12} aria-hidden="true" />
              A IA recomenda assumir o atendimento manualmente — revise com atenção antes de enviar.
            </p>
          ) : null}
          <div className="ai-suggestion__actions">
            <span className="ai-suggestion__time">Gerada às {formatTime(visibleSuggestion.generatedAt)}</span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setSuggestionDismissedAt(visibleSuggestion.generatedAt)}
            >
              Descartar
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setMode('message');
                setDraft(visibleSuggestion.suggestion);
                setSuggestionDismissedAt(visibleSuggestion.generatedAt);
                setFormError(null);
                requestAnimationFrame(() => {
                  const element = textareaRef.current;
                  if (!element) return;
                  element.focus();
                  element.setSelectionRange(visibleSuggestion.suggestion.length, visibleSuggestion.suggestion.length);
                });
              }}
            >
              <Wand2 size={13} aria-hidden="true" />
              Usar sugestão
            </button>
          </div>
        </div>
      ) : null}

      {!isNote && externalBlocked ? (
        <div className={`note-banner ${isClosed ? '' : 'note-banner--warning'} composer__blocked`.trim()} role="status">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            {isClosed ? (
              <>
                <strong>Atendimento encerrado.</strong> Reabra a conversa no topo para voltar a responder ao cliente. Notas
                internas continuam liberadas.
              </>
            ) : (
              <>
                <strong>Canal indisponível.</strong> O canal {channelName ? `“${channelName}” ` : ''}não está conectado — o
                envio pelo WhatsApp está bloqueado. Registre uma nota interna ou peça a reconexão ao administrador.
              </>
            )}
          </span>
        </div>
      ) : null}

      <div className="composer__box">
        <div className="composer__modes" role="tablist" aria-label="Tipo de registro">
          <button
            type="button"
            role="tab"
            aria-selected={!isNote}
            className={`composer__mode ${!isNote ? 'is-active' : ''}`.trim()}
            onClick={() => {
              setMode('message');
              setFormError(null);
            }}
          >
            <MessageSquareText size={14} aria-hidden="true" />
            Mensagem
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isNote}
            className={`composer__mode composer__mode--note ${isNote ? 'is-active' : ''}`.trim()}
            onClick={() => {
              setMode('note');
              setFormError(null);
              setAttachment(null);
              setShowQuickReplies(false);
              requestAnimationFrame(() => textareaRef.current?.focus());
            }}
          >
            <StickyNote size={14} aria-hidden="true" />
            Nota interna
          </button>
          {isNote ? (
            <span className="composer__mode-hint">
              <Lock size={11} aria-hidden="true" />
              Visível só para a equipe
            </span>
          ) : null}
        </div>

        {quickOpen ? (
          <div className="quick-replies" role="listbox" aria-label="Respostas rápidas">
            <p className="quick-replies__title">
              <Zap size={12} aria-hidden="true" />
              Respostas rápidas — setas para navegar, Enter para inserir
            </p>
            <ul className="quick-replies__list">
              {filteredQuickReplies.map((reply, index) => (
                <li key={reply.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === quickIndex}
                    className={`quick-reply ${index === quickIndex ? 'is-active' : ''}`.trim()}
                    onMouseEnter={() => setQuickIndex(index)}
                    onClick={() => applyQuickReply(reply)}
                  >
                    <span className="quick-reply__shortcut">{reply.shortcut}</span>
                    <span className="quick-reply__content">{truncate(reply.content, 130)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {attachment ? (
          <div className="composer__attachment">
            <span className="composer__attachment-icon" aria-hidden="true">
              <AttachIcon size={16} />
            </span>
            <span className="composer__attachment-text">
              <strong>{attachment.originalName}</strong>
              <small>
                {attachment.messageType === 'IMAGE'
                  ? 'Imagem'
                  : attachment.messageType === 'AUDIO'
                    ? 'Áudio'
                    : attachment.messageType === 'VIDEO'
                      ? 'Vídeo'
                      : 'Documento'}{' '}
                · {formatBytes(attachment.size)} · pronto para enviar
              </small>
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--sm"
              onClick={() => setAttachment(null)}
              aria-label="Remover anexo"
              title="Remover anexo"
            >
              <X size={14} />
            </button>
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          className="composer__input"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (formError) setFormError(null);
            if (event.target.value === '' || !event.target.value.startsWith('/')) setShowQuickReplies(false);
          }}
          onKeyDown={handleKeyDown}
          rows={1}
          maxLength={4096}
          placeholder={
            isNote
              ? 'Registre um combinado, contexto ou próximo passo — o cliente não vê esta nota…'
              : blockedForMode
                ? 'Envio bloqueado neste momento. Use uma nota interna ou reabra o atendimento.'
                : 'Escreva uma mensagem… Use / para respostas rápidas'
          }
          aria-label={isNote ? 'Nota interna' : 'Mensagem para o cliente'}
          disabled={sending}
        />

        <div className="composer__toolbar">
          <div className="composer__tools">
            {!isNote ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,audio/mpeg,audio/ogg,audio/webm,audio/mp4,video/mp4,video/webm"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  className="composer__tool"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || sending || blockedForMode}
                  title="Anexar imagem, áudio, vídeo ou PDF (até 10 MB)"
                >
                  {uploading ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Paperclip size={15} aria-hidden="true" />}
                  <span>{uploading ? 'Enviando arquivo…' : attachment ? 'Trocar anexo' : 'Anexar'}</span>
                </button>
                <button
                  type="button"
                  className={`composer__tool ${quickOpen ? 'is-active' : ''}`.trim()}
                  onClick={() => {
                    setDraft('/');
                    setShowQuickReplies(true);
                    textareaRef.current?.focus();
                  }}
                  disabled={sending || quickReplies.length === 0}
                  title="Inserir resposta rápida"
                >
                  <Zap size={15} aria-hidden="true" />
                  <span>Atalhos</span>
                </button>
              </>
            ) : null}
          </div>

          <div className="composer__actions">
            {!isNote ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm composer__ai"
                onClick={onRequestSuggestion}
                disabled={aiLoading || sending || aiOff}
                title={
                  aiOff
                    ? 'A IA está desligada para esta conversa. Ative o copiloto na ficha para receber sugestões.'
                    : `Sugerir resposta com IA (${AI_MODE_LABEL[conversation.aiMode]})`
                }
              >
                {aiLoading ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
                {aiLoading ? 'Pensando…' : 'Sugerir com IA'}
              </button>
            ) : null}
            <button
              type="button"
              className={`btn btn--sm ${isNote ? 'composer__send-note' : 'btn--primary'}`}
              onClick={() => void handleSend()}
              disabled={sending || uploading || (!isNote && blockedForMode)}
              title={isNote ? 'Salvar nota interna (Enter)' : 'Enviar mensagem (Enter)'}
            >
              {sending ? (
                <Loader2 size={14} className="is-spinning" aria-hidden="true" />
              ) : isNote ? (
                <StickyNote size={14} aria-hidden="true" />
              ) : (
                <SendHorizontal size={14} aria-hidden="true" />
              )}
              {sending ? (isNote ? 'Salvando…' : 'Enviando…') : isNote ? 'Salvar nota' : 'Enviar'}
            </button>
          </div>
        </div>
      </div>

      <div className="composer__foot">
        <span className="composer__hint">
          <CornerDownLeft size={11} aria-hidden="true" />
          Enter envia · Shift + Enter quebra linha
        </span>
        {formError ? (
          <span className="composer__error" role="alert">
            {formError}
          </span>
        ) : (
          <span className="composer__counter">{draft.length}/4096</span>
        )}
      </div>
    </div>
  );
}
