'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Loader2,
  MessageSquarePlus,
  PanelRightOpen,
  Phone,
  Power,
  RefreshCw,
  UserRoundPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ChatSidebar } from '@/components/chat/chat-sidebar';
import { Composer, type OutgoingDraft } from '@/components/chat/composer';
import { ContextPanel } from '@/components/chat/context-panel';
import { MessageThread } from '@/components/chat/message-thread';
import { Avatar } from '@/components/ui/avatar';
import { ErrorState, FullScreenLoader, PageLoader } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/hooks/use-auth';
import { useFocusBrand } from '@/hooks/use-focus-brand';
import { useSocketEvent } from '@/hooks/use-socket';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle, brandStyle } from '@/lib/brand';
import { formatCurrency, formatPhone } from '@/lib/format';
import { AI_MODE_META, CHANNEL_STATUS_META, CONVERSATION_STATUS_META, LEAD_STATUS_META, ROLE_LABEL } from '@/lib/labels';
import { ApiError, getErrorMessage } from '@/services/api';
import { channelsService } from '@/services/channels.service';
import { conversationsService } from '@/services/conversations.service';
import { integrationsService } from '@/services/integrations.service';
import type {
  Brand,
  Channel,
  ContactLite,
  ConversationSummary,
  ReplySuggestion,
  Task,
  Workspace,
} from '@/types';

function channelShortName(name: string): string {
  const parts = name.split('·');
  return (parts.length > 1 ? parts[parts.length - 1] : name).trim();
}

export default function ChatWorkspacePage() {
  const params = useParams<{ slug: string; conversationId: string }>();
  const slug = params?.slug ?? '';
  const conversationId = params?.conversationId ?? '';
  const router = useRouter();
  const toast = useToast();
  const { user, brands } = useAuth();
  const { setFocusBrand } = useFocusBrand();

  const brand = useMemo(() => brands.find((item) => item.slug === slug) ?? null, [brands, slug]);

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<ReplySuggestion | null>(null);

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Modo Foco: a paleta da marca vira o tema do app enquanto o chat está aberto ──
  useEffect(() => {
    if (!brand) return undefined;
    setFocusBrand({ id: brand.id, name: brand.name, slug: brand.slug, theme: brand.theme });
    return () => setFocusBrand(null);
  }, [brand, setFocusBrand]);

  useEffect(() => {
    setWorkspace(null);
    setError(null);
    setMissing(null);
    setSuggestion(null);
    setSearch('');
    setSidebarOpen(false);
    setPanelOpen(false);
    setAiLoading(false);
  }, [conversationId]);

  useEffect(
    () => () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (listRefreshTimerRef.current) clearTimeout(listRefreshTimerRef.current);
    },
    [],
  );

  const markReadLocally = useCallback(() => {
    setWorkspace((previous) =>
      previous && previous.conversation.unreadCount > 0
        ? { ...previous, conversation: { ...previous.conversation, unreadCount: 0 } }
        : previous,
    );
    setConversations((previous) =>
      previous.some((item) => item.id === conversationId && item.unreadCount > 0)
        ? previous.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item))
        : previous,
    );
  }, [conversationId]);

  const loadAll = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!brand || !conversationId) return;
      if (!options.silent) {
        setLoading(true);
        setError(null);
        setMissing(null);
      }
      try {
        const [ws, list, channelList] = await Promise.all([
          conversationsService.getWorkspace(conversationId),
          conversationsService.list(brand.id),
          channelsService.list(brand.id),
        ]);
        if (ws.conversation.brandId !== brand.id) {
          setMissing('Esta conversa não pertence à marca selecionada. Verifique o link ou volte para a Torre de Controle.');
          setWorkspace(null);
          setLoading(false);
          return;
        }
        setWorkspace({ ...ws, conversation: { ...ws.conversation, unreadCount: 0 } });
        setConversations(list.map((item) => (item.id === ws.conversation.id ? { ...item, unreadCount: 0 } : item)));
        setChannels(channelList);
        if (ws.conversation.unreadCount > 0) {
          void conversationsService.markRead(conversationId).catch(() => undefined);
        }
      } catch (loadError) {
        if (!options.silent) {
          if (loadError instanceof ApiError && (loadError.status === 404 || loadError.status === 403)) {
            setMissing(
              loadError.status === 403
                ? 'Você não tem acesso a esta conversa. Ela pode pertencer a outra marca ou a outro atendente.'
                : 'Conversa não encontrada. Ela pode ter sido removida ou o link está incorreto.',
            );
            setWorkspace(null);
          } else {
            setError(getErrorMessage(loadError, 'Não foi possível carregar a conversa agora.'));
          }
        }
      } finally {
        if (!options.silent) setLoading(false);
      }
    },
    [brand, conversationId],
  );

  useEffect(() => {
    if (!brand) return;
    void loadAll();
  }, [brand, loadAll]);

  const refreshWorkspace = useCallback(async () => {
    if (!conversationId || !brand) return;
    setRefreshing(true);
    try {
      const ws = await conversationsService.getWorkspace(conversationId);
      if (ws.conversation.brandId !== brand.id) return;
      setWorkspace((previous) => {
        if (!previous || previous.conversation.id !== ws.conversation.id) return previous;
        return { ...ws, conversation: { ...ws.conversation, unreadCount: 0 } };
      });
    } catch {
      // Atualização silenciosa: mantém os dados atuais em caso de falha momentânea.
    } finally {
      setRefreshing(false);
    }
  }, [brand, conversationId]);

  const scheduleWorkspaceRefresh = useCallback(
    (delay = 450) => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshWorkspace();
      }, delay);
    },
    [refreshWorkspace],
  );

  const scheduleListRefresh = useCallback(() => {
    if (!brand) return;
    if (listRefreshTimerRef.current) return;
    listRefreshTimerRef.current = setTimeout(() => {
      listRefreshTimerRef.current = null;
      conversationsService
        .list(brand.id)
        .then((list) => {
          setConversations(list.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item)));
        })
        .catch(() => undefined);
    }, 350);
  }, [brand, conversationId]);

  const applyConversationUpdate = useCallback(
    (summary: ConversationSummary) => {
      setWorkspace((previous) => {
        if (!previous || previous.conversation.id !== summary.id) return previous;
        return {
          ...previous,
          conversation: { ...summary, lead: previous.conversation.lead, unreadCount: 0 },
        };
      });
      setConversations((previous) => {
        const withUnread = summary.id === conversationId ? { ...summary, unreadCount: 0 } : summary;
        const exists = previous.some((item) => item.id === summary.id);
        const next = exists ? previous.map((item) => (item.id === summary.id ? withUnread : item)) : [withUnread, ...previous];
        return [...next].sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
      });
    },
    [conversationId],
  );

  // ── Tempo real ─────────────────────────────────────────────────────────────
  useSocketEvent('message:new', (payload) => {
    if (!brand || payload.brandId !== brand.id) return;
    const { message, conversationId: targetId } = payload;
    const isCurrent = targetId === conversationId;
    const inbound = message.senderType === 'CONTACT' && !message.isInternalNote;
    const preview = {
      body: message.body,
      senderType: message.senderType,
      messageType: message.messageType,
      isInternalNote: message.isInternalNote,
      createdAt: message.createdAt,
    };

    if (isCurrent) {
      let appended = false;
      setWorkspace((previous) => {
        if (!previous || previous.conversation.id !== targetId) return previous;
        if (previous.messages.some((item) => item.id === message.id)) {
          return {
            ...previous,
            conversation: { ...previous.conversation, unreadCount: 0, lastMessageAt: message.createdAt, lastMessage: preview },
          };
        }
        appended = true;
        return {
          ...previous,
          messages: [...previous.messages, message],
          conversation: { ...previous.conversation, unreadCount: 0, lastMessageAt: message.createdAt, lastMessage: preview },
        };
      });
      if (inbound) {
        void conversationsService.markRead(targetId).catch(() => undefined);
      }
      if (appended && message.senderType !== 'SYSTEM') void refreshWorkspace();
    }

    let found = true;
    setConversations((previous) => {
      const exists = previous.some((item) => item.id === targetId);
      if (!exists) {
        found = false;
        return previous;
      }
      const updated = previous.map((item) => {
        if (item.id !== targetId) return item;
        return {
          ...item,
          lastMessageAt: message.createdAt,
          lastMessage: preview,
          unreadCount: isCurrent ? 0 : inbound ? item.unreadCount + 1 : item.unreadCount,
        };
      });
      return [...updated].sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    });
    if (!found) scheduleListRefresh();
  });

  useSocketEvent('conversation:updated', (payload) => {
    if (!brand || payload.brandId !== brand.id) return;
    if (!payload.conversation) {
      if (payload.conversationId === conversationId) scheduleWorkspaceRefresh(200);
      scheduleListRefresh();
      return;
    }
    const summary = payload.conversation;
    const withUnread = summary.id === conversationId ? { ...summary, unreadCount: 0 } : summary;
    setConversations((previous) => {
      const exists = previous.some((item) => item.id === summary.id);
      const next = exists ? previous.map((item) => (item.id === summary.id ? withUnread : item)) : [withUnread, ...previous];
      return [...next].sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    });
    if (summary.id === conversationId) {
      setWorkspace((previous) => {
        if (!previous || previous.conversation.id !== summary.id) return previous;
        return { ...previous, conversation: { ...withUnread, lead: previous.conversation.lead } };
      });
    }
  });

  useSocketEvent('channel:updated', (payload) => {
    if (!brand || payload.brandId !== brand.id) return;
    const updated = payload.channel;
    setChannels((previous) => {
      const exists = previous.some((item) => item.id === updated.id);
      return exists ? previous.map((item) => (item.id === updated.id ? updated : item)) : [...previous, updated];
    });
  });

  // ── Ações ──────────────────────────────────────────────────────────────────
  const handleSend = useCallback(
    async (draft: OutgoingDraft): Promise<boolean> => {
      if (sending) return false;
      setSending(true);
      try {
        const message = await conversationsService.sendMessage(conversationId, {
          body: draft.body,
          isInternalNote: draft.isInternalNote,
          ...(draft.isInternalNote
            ? {}
            : { messageType: draft.messageType ?? 'TEXT', mediaUrl: draft.mediaUrl ?? null }),
        });
        const preview = {
          body: message.body,
          senderType: message.senderType,
          messageType: message.messageType,
          isInternalNote: message.isInternalNote,
          createdAt: message.createdAt,
        };
        setWorkspace((previous) => {
          if (!previous) return previous;
          const messages = previous.messages.some((item) => item.id === message.id)
            ? previous.messages
            : [...previous.messages, message];
          return {
            ...previous,
            messages,
            conversation: {
              ...previous.conversation,
              lastMessageAt: message.createdAt,
              lastMessage: preview,
            },
          };
        });
        setConversations((previous) => {
          const updated = previous.map((item) =>
            item.id === conversationId ? { ...item, lastMessageAt: message.createdAt, lastMessage: preview, unreadCount: 0 } : item,
          );
          return [...updated].sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
        });
        setSuggestion(null);
        scheduleWorkspaceRefresh(draft.isInternalNote ? 500 : 700);
        return true;
      } catch (sendError) {
        toast.error(
          draft.isInternalNote ? 'Não foi possível salvar a nota interna' : 'Mensagem não enviada',
          getErrorMessage(sendError),
        );
        if (sendError instanceof ApiError && sendError.status === 409) void refreshWorkspace();
        return false;
      } finally {
        setSending(false);
      }
    },
    [conversationId, refreshWorkspace, scheduleWorkspaceRefresh, sending, toast],
  );

  const handleRequestSuggestion = useCallback(async () => {
    if (aiLoading) return;
    setAiLoading(true);
    try {
      const result = await integrationsService.suggestReply(conversationId);
      setSuggestion(result);
    } catch (suggestError) {
      toast.error('Não foi possível gerar a sugestão', getErrorMessage(suggestError));
    } finally {
      setAiLoading(false);
    }
  }, [aiLoading, conversationId, toast]);

  const openTransfer = () => {
    setTransferTarget(workspace?.conversation.assignedUserId ?? '');
    setTransferOpen(true);
  };

  const handleTransfer = async () => {
    if (transferring) return;
    setTransferring(true);
    try {
      const summary = await conversationsService.update(conversationId, {
        assignedUserId: transferTarget || null,
      });
      applyConversationUpdate(summary);
      setTransferOpen(false);
      const targetName = transferTarget
        ? workspace?.team.find((member) => member.id === transferTarget)?.name ?? summary.assignedUser?.name ?? 'atendente'
        : null;
      toast.success(
        targetName ? `Atendimento transferido para ${targetName}` : 'Atendimento devolvido para a fila',
        'O responsável e o histórico foram atualizados.',
      );
      scheduleWorkspaceRefresh(300);
    } catch (transferError) {
      toast.error('Não foi possível transferir o atendimento', getErrorMessage(transferError));
    } finally {
      setTransferring(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!workspace || statusBusy) return;
    const closing = workspace.conversation.status !== 'CLOSED';
    setStatusBusy(true);
    try {
      const summary = await conversationsService.update(conversationId, { status: closing ? 'CLOSED' : 'OPEN' });
      applyConversationUpdate(summary);
      toast.success(
        closing ? 'Atendimento encerrado' : 'Atendimento reaberto',
        closing ? 'O cliente ainda pode responder, mas o envio fica bloqueado até reabrir.' : 'Você já pode voltar a responder ao cliente.',
      );
      scheduleWorkspaceRefresh(350);
    } catch (statusError) {
      toast.error('Não foi possível alterar o status', getErrorMessage(statusError));
    } finally {
      setStatusBusy(false);
    }
  };

  // ── Estados de carregamento / erro ─────────────────────────────────────────
  if (!brand) {
    if (brands.length === 0) return <FullScreenLoader label="Abrindo a marca em foco…" />;
    return (
      <div className="page page--centered">
        <ErrorState
          title="Marca não encontrada"
          description={`Não existe uma marca com o endereço “${slug}” ou você não tem acesso a ela.`}
          onRetry={() => router.push('/control-tower')}
          retryLabel="Voltar para a Torre de Controle"
        />
      </div>
    );
  }

  if (!user) return null;

  const conversation = workspace?.conversation ?? null;
  const channel = conversation
    ? channels.find((item) => item.id === conversation.channelId) ?? conversation.channel ?? null
    : null;
  const channelConnected = channel?.status === 'CONNECTED';
  const channelStatusMeta = channel ? CHANNEL_STATUS_META[channel.status] : null;
  const statusMeta = conversation ? CONVERSATION_STATUS_META[conversation.status] : null;
  const aiMeta = conversation ? AI_MODE_META[conversation.aiMode] : null;
  const team = workspace?.team ?? [];

  const handleContactUpdated = (contact: ContactLite) => {
    setWorkspace((previous) =>
      previous ? { ...previous, conversation: { ...previous.conversation, contact } } : previous,
    );
    setConversations((previous) =>
      previous.map((item) => (item.id === conversationId ? { ...item, contact } : item)),
    );
  };

  const handleTasksChange = (tasks: Task[]) => {
    setWorkspace((previous) => (previous ? { ...previous, tasks } : previous));
  };

  return (
    <div
      className={`chat-workspace ${sidebarOpen ? 'is-sidebar-open' : ''} ${panelOpen ? 'is-panel-open' : ''}`.trim()}
      style={brandStyle(brand.theme)}
    >
      <ChatSidebar
        brand={brand}
        conversations={conversations}
        activeConversationId={conversationId}
        loading={loading}
        search={search}
        onSearchChange={setSearch}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <section className="chat-main" aria-label="Conversa em atendimento">
        <header className="chat-header">
          <div className="chat-header__left">
            <button
              type="button"
              className="icon-btn chat-header__menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir lista de conversas"
              title="Conversas da marca"
            >
              <Users size={18} />
            </button>

            {conversation ? (
              <>
                <Avatar name={conversation.contact.name} size="md" tone="accent" accent={brand.theme.primary} />
                <div className="chat-header__ident">
                  <div className="chat-header__name-row">
                    <h1 className="chat-header__name">{conversation.contact.name}</h1>
                    {statusMeta ? <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span> : null}
                    {aiMeta && conversation.aiMode !== 'OFF' ? (
                      <span className={`badge badge--${aiMeta.tone} chat-header__ai`} title={aiMeta.description}>
                        <Bot size={11} aria-hidden="true" />
                        {aiMeta.short}
                      </span>
                    ) : null}
                  </div>
                  <div className="chat-header__meta">
                    <span className="chat-header__meta-item">
                      <Phone size={12} aria-hidden="true" />
                      {formatPhone(conversation.contact.phone)}
                    </span>
                    {channel ? (
                      <span className={`chat-header__channel chat-header__channel--${channel.status}`} title={`${channel.name} · ${channelStatusMeta?.label}`}>
                        {channelConnected ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
                        {channelShortName(channel.name)} · {channelStatusMeta?.label}
                      </span>
                    ) : null}
                    {conversation.stage ? (
                      <span className="chat-header__stage">
                        <span style={{ background: conversation.stage.color }} aria-hidden="true" />
                        {conversation.stage.name}
                      </span>
                    ) : null}
                    {conversation.estimatedValue > 0 ? (
                      <span className="chat-header__value">{formatCurrency(conversation.estimatedValue)}</span>
                    ) : null}
                    {conversation.contact.tags.slice(0, 2).map((tag) => (
                      <span key={tag} className="chip chat-header__tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="chat-header__ident">
                <div className="skeleton" style={{ width: 150, height: 16 }} />
                <div className="skeleton" style={{ width: 230, height: 11, marginTop: 8 }} />
              </div>
            )}
          </div>

          <div className="chat-header__actions">
            {conversation ? (
              <>
                <button type="button" className="btn btn--secondary btn--sm" onClick={openTransfer} title="Transferir atendimento">
                  <UserRoundPlus size={15} aria-hidden="true" />
                  <span className="chat-header__btn-label">Transferir</span>
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${conversation.status === 'CLOSED' ? 'btn--outline' : 'btn--ghost'}`}
                  onClick={() => void handleToggleStatus()}
                  disabled={statusBusy}
                  title={conversation.status === 'CLOSED' ? 'Reabrir atendimento' : 'Encerrar atendimento'}
                >
                  {statusBusy ? (
                    <Loader2 size={14} className="is-spinning" aria-hidden="true" />
                  ) : conversation.status === 'CLOSED' ? (
                    <MessageSquarePlus size={15} aria-hidden="true" />
                  ) : (
                    <Power size={15} aria-hidden="true" />
                  )}
                  <span className="chat-header__btn-label">{conversation.status === 'CLOSED' ? 'Reabrir' : 'Encerrar'}</span>
                </button>
              </>
            ) : null}
            <button
              type="button"
              className={`icon-btn chat-header__panel-toggle ${panelOpen ? 'is-active' : ''}`.trim()}
              onClick={() => setPanelOpen((open) => !open)}
              aria-label="Abrir ficha contextual"
              title="Ficha contextual do cliente"
            >
              <PanelRightOpen size={18} />
            </button>
          </div>
        </header>

        {channel && conversation && !channelConnected ? (
          <div className="note-banner note-banner--warning chat-channel-alert" role="status">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              <strong>Canal {channelShortName(channel.name)} {channelStatusMeta?.label.toLowerCase()}.</strong> {channelStatusMeta?.hint} Você
              pode registrar notas internas normalmente; o envio externo será liberado quando o canal voltar a conectar.
            </span>
          </div>
        ) : null}

        <div className="chat-main__body">
          {loading && !workspace ? (
            <div className="chat-main__state">
              <PageLoader label="Carregando histórico da conversa…" />
            </div>
          ) : missing ? (
            <div className="chat-main__state">
              <ErrorState
                title="Conversa indisponível"
                description={missing}
                onRetry={() => router.push('/control-tower')}
                retryLabel="Voltar para a Torre de Controle"
              />
            </div>
          ) : error ? (
            <div className="chat-main__state">
              <ErrorState
                title="Não foi possível abrir a conversa"
                description={error}
                onRetry={() => void loadAll()}
              />
            </div>
          ) : conversation && workspace ? (
            <>
              <MessageThread
                messages={workspace.messages}
                conversationId={conversation.id}
                contactName={conversation.contact.name}
                brandName={brand.name}
                brandPrimary={brand.theme.primary}
              />
              <Composer
                key={conversation.id}
                conversation={conversation}
                channelConnected={channelConnected}
                channelName={channel?.name ?? null}
                quickReplies={workspace.quickReplies}
                sending={sending}
                aiLoading={aiLoading}
                suggestion={suggestion}
                onSend={handleSend}
                onRequestSuggestion={() => void handleRequestSuggestion()}
                onDismissSuggestion={() => setSuggestion(null)}
              />
            </>
          ) : null}
        </div>
      </section>

      {workspace && conversation ? (
        <div className="chat-context-wrap">
          <ContextPanel
            workspace={workspace}
            brand={brand}
            currentUserId={user.id}
            onClose={() => setPanelOpen(false)}
            onContactUpdated={handleContactUpdated}
            onTasksChange={handleTasksChange}
            onConversationUpdated={applyConversationUpdate}
            onRefresh={refreshWorkspace}
            refreshing={refreshing}
          />
        </div>
      ) : null}

      {sidebarOpen ? <button type="button" className="chat-scrim chat-scrim--sidebar" aria-label="Fechar lista de conversas" onClick={() => setSidebarOpen(false)} /> : null}
      {panelOpen ? <button type="button" className="chat-scrim chat-scrim--panel" aria-label="Fechar ficha contextual" onClick={() => setPanelOpen(false)} /> : null}

      <Modal
        open={transferOpen}
        onClose={() => {
          if (!transferring) setTransferOpen(false);
        }}
        title="Transferir atendimento"
        kicker="Repasse com contexto"
        subtitle={
          conversation
            ? `Escolha quem assume a conversa com ${conversation.contact.name}. O histórico, as notas e as tarefas vão junto.`
            : undefined
        }
        size="sm"
        locked={transferring}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setTransferOpen(false)} disabled={transferring}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void handleTransfer()} disabled={transferring}>
              {transferring ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <UserRoundPlus size={15} aria-hidden="true" />}
              {transferring ? 'Transferindo…' : transferTarget ? 'Transferir atendimento' : 'Devolver para a fila'}
            </button>
          </>
        }
      >
        {conversation ? (
          <div className="transfer-form">
            <div className="transfer-current" style={brandAccentStyle(brand.theme.primary)}>
              <span className="transfer-current__label">Responsável atual</span>
              <span className="transfer-current__value">
                {conversation.assignedUser ? (
                  <>
                    <Avatar name={conversation.assignedUser.name} size="xs" tone="accent" accent={brand.theme.primary} />
                    {conversation.assignedUser.name}
                  </>
                ) : (
                  'Fila geral — sem responsável'
                )}
              </span>
            </div>

            <div className="transfer-options" role="radiogroup" aria-label="Escolher novo responsável">
              {team.map((member) => {
                const checked = transferTarget === member.id;
                const isCurrent = conversation.assignedUserId === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    className={`transfer-option ${checked ? 'is-selected' : ''}`.trim()}
                    onClick={() => setTransferTarget(member.id)}
                  >
                    <Avatar name={member.name} size="sm" tone="neutral" />
                    <span className="transfer-option__info">
                      <strong>
                        {member.name}
                        {member.id === user.id ? ' · você' : ''}
                      </strong>
                      <small>
                        {ROLE_LABEL[member.role]}
                        {isCurrent ? ' · responsável atual' : ''}
                      </small>
                    </span>
                    <span className="transfer-option__radio" aria-hidden="true" />
                  </button>
                );
              })}
              <button
                type="button"
                role="radio"
                aria-checked={transferTarget === ''}
                className={`transfer-option ${transferTarget === '' ? 'is-selected' : ''}`.trim()}
                onClick={() => setTransferTarget('')}
              >
                <span className="transfer-option__queue" aria-hidden="true">
                  <Users size={16} />
                </span>
                <span className="transfer-option__info">
                  <strong>Devolver para a fila geral</strong>
                  <small>Qualquer atendente da marca poderá assumir</small>
                </span>
                <span className="transfer-option__radio" aria-hidden="true" />
              </button>
            </div>

            {transferTarget === conversation.assignedUserId ? (
              <p className="note-banner">Este já é o responsável atual. Escolha outra pessoa ou devolva para a fila.</p>
            ) : (
              <p className="context-hint">
                Etapa atual: {conversation.stage?.name ?? 'sem etapa'} · Status do lead:{' '}
                {conversation.lead ? LEAD_STATUS_META[conversation.lead.status].label : 'sem lead vinculado'}
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
