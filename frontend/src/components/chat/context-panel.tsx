'use client';

import {
  Bot,
  CalendarClock,
  Check,
  CircleCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  History,
  Kanban,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquareText,
  Plus,
  RefreshCw,
  Save,
  Search,
  StickyNote,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { TagInput } from '@/components/ui/tag-input';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle } from '@/lib/brand';
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  formatRelative,
  fromDateTimeLocal,
  toDateTimeLocal,
} from '@/lib/format';
import { AI_MODE_META, CONVERSATION_STATUS_META, LEAD_STATUS_META } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { conversationsService } from '@/services/conversations.service';
import { crmService } from '@/services/crm.service';
import { integrationsService } from '@/services/integrations.service';
import type {
  AiMode,
  Brand,
  ContactLite,
  ConversationStatus,
  ConversationSummary,
  LeadEvent,
  Task,
  Workspace,
} from '@/types';

type ContextTab = 'profile' | 'tasks' | 'timeline';

interface ContextPanelProps {
  workspace: Workspace;
  brand: Brand;
  currentUserId: string;
  onClose: () => void;
  onContactUpdated: (contact: ContactLite) => void;
  onTasksChange: (tasks: Task[]) => void;
  onConversationUpdated: (conversation: ConversationSummary) => void;
  onRefresh: () => Promise<void> | void;
  refreshing: boolean;
}

const EVENT_ICON: Record<string, LucideIcon> = {
  MESSAGE_SENT: MessageSquareText,
  NOTE_ADDED: StickyNote,
  STAGE_CHANGED: Kanban,
  ASSIGNED: UserRound,
  TASK_CREATED: CalendarClock,
  TASK_COMPLETED: CircleCheck,
  CONVERSATION_CLOSED: CircleCheck,
  CONVERSATION_REOPENED: MessageSquareText,
  LEAD_CREATED: Plus,
};

function tomorrowMorning(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  return toDateTimeLocal(date);
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function isOverdue(task: Task): boolean {
  return !task.completedAt && new Date(task.dueAt).getTime() < Date.now();
}

export function ContextPanel({
  workspace,
  brand,
  currentUserId,
  onClose,
  onContactUpdated,
  onTasksChange,
  onConversationUpdated,
  onRefresh,
  refreshing,
}: ContextPanelProps) {
  const toast = useToast();
  const { conversation, tasks, events, team } = workspace;
  const contact = conversation.contact;
  const leadRef = conversation.lead;

  const [tab, setTab] = useState<ContextTab>('profile');

  // ── Ficha do contato ───────────────────────────────────────────────────────
  const [name, setName] = useState(contact.name);
  const [email, setEmail] = useState(contact.email ?? '');
  const [document, setDocument] = useState(contact.document ?? '');
  const [tags, setTags] = useState<string[]>(contact.tags);
  const [customData, setCustomData] = useState<Record<string, string>>({});
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // ── ViaCEP ─────────────────────────────────────────────────────────────────
  const [cepLoading, setCepLoading] = useState(false);
  const [cepMessage, setCepMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  // ── Andamento / IA ─────────────────────────────────────────────────────────
  const [patching, setPatching] = useState<'status' | 'ai' | null>(null);

  // ── Tarefas ────────────────────────────────────────────────────────────────
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueAt, setTaskDueAt] = useState(tomorrowMorning);
  const [taskAssignee, setTaskAssignee] = useState(currentUserId);
  const [creatingTask, setCreatingTask] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);

  const resetContactForm = useCallback(() => {
    const source = workspace.conversation.contact;
    setName(source.name);
    setEmail(source.email ?? '');
    setDocument(source.document ?? '');
    setTags(source.tags);
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(source.customData ?? {})) next[key] = stringifyValue(value);
    setCustomData(next);
    setContactError(null);
    setCepMessage(null);
  }, [workspace.conversation.contact]);

  useEffect(() => {
    resetContactForm();
  }, [resetContactForm]);

  const dirty = useMemo(() => {
    if (name.trim() !== contact.name) return true;
    if (email.trim() !== (contact.email ?? '')) return true;
    if (document.trim() !== (contact.document ?? '')) return true;
    if (tags.length !== contact.tags.length || tags.some((tag, index) => tag !== contact.tags[index])) return true;
    const base = contact.customData ?? {};
    const keys = new Set([...Object.keys(base), ...Object.keys(customData)]);
    for (const key of keys) {
      if (stringifyValue(base[key]) !== (customData[key] ?? '')) return true;
    }
    return false;
  }, [name, email, document, tags, customData, contact]);

  const setField = (key: string, value: string) => {
    setCustomData((previous) => ({ ...previous, [key]: value }));
  };

  const handleSaveContact = async (event?: FormEvent) => {
    event?.preventDefault();
    if (savingContact) return;
    if (!name.trim()) {
      setContactError('O nome do contato é obrigatório.');
      return;
    }
    setSavingContact(true);
    setContactError(null);
    try {
      const cleanedCustom: Record<string, unknown> = { ...(contact.customData ?? {}) };
      for (const field of brand.customFields ?? []) {
        cleanedCustom[field.key] = (customData[field.key] ?? '').trim();
      }
      for (const key of ['cep', 'endereco', 'numero', 'complemento', 'bairro', 'cidade', 'estado']) {
        if (customData[key] !== undefined) cleanedCustom[key] = customData[key]!.trim();
      }
      const updated = await crmService.updateContact(contact.id, {
        name: name.trim(),
        email: email.trim() || null,
        document: document.trim() || null,
        tags,
        customData: cleanedCustom,
      });
      onContactUpdated({
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: updated.email,
        document: updated.document,
        tags: updated.tags,
        customData: updated.customData,
      });
      toast.success('Ficha atualizada', `Os dados de ${updated.name} foram salvos.`);
      void onRefresh();
    } catch (error) {
      const message = getErrorMessage(error);
      setContactError(message);
      toast.error('Não foi possível salvar a ficha', message);
    } finally {
      setSavingContact(false);
    }
  };

  const handleLookupCep = async () => {
    const digits = (customData.cep ?? '').replace(/\D/g, '');
    if (digits.length !== 8) {
      setCepMessage({ tone: 'danger', text: 'Informe um CEP válido com 8 dígitos para buscar o endereço.' });
      return;
    }
    setCepLoading(true);
    setCepMessage(null);
    try {
      const address = await integrationsService.lookupCep(digits);
      setCustomData((previous) => ({
        ...previous,
        cep: address.cep || previous.cep || digits,
        endereco: address.street || previous.endereco || '',
        complemento: address.complement || previous.complemento || '',
        bairro: address.district || previous.bairro || '',
        cidade: address.city || previous.cidade || '',
        estado: address.state || previous.estado || '',
      }));
      setCepMessage({
        tone: 'success',
        text: `${address.street || 'Endereço'} · ${address.district || ''} · ${address.city}/${address.state}`.replace(/\s·\s·/g, ' · '),
      });
    } catch (error) {
      setCepMessage({ tone: 'danger', text: getErrorMessage(error, 'CEP não encontrado. Confira os números e tente novamente.') });
    } finally {
      setCepLoading(false);
    }
  };

  // ── Andamento ──────────────────────────────────────────────────────────────
  const patchConversation = async (kind: 'status' | 'ai', patch: { status?: ConversationStatus; aiMode?: AiMode }) => {
    if (patching) return;
    setPatching(kind);
    try {
      const updated = await conversationsService.update(conversation.id, patch);
      onConversationUpdated(updated);
      toast.success(kind === 'status' ? 'Status atualizado' : 'Modo de IA atualizado');
      void onRefresh();
    } catch (error) {
      toast.error('Não foi possível atualizar o atendimento', getErrorMessage(error));
    } finally {
      setPatching(null);
    }
  };

  // ── Tarefas ────────────────────────────────────────────────────────────────
  const sortedTasks = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if (Boolean(a.completedAt) !== Boolean(b.completedAt)) return a.completedAt ? 1 : -1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      }),
    [tasks],
  );
  const pendingCount = tasks.filter((task) => !task.completedAt).length;

  const handleCreateTask = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingTask) return;
    if (!leadRef) {
      setTaskError('Esta conversa ainda não tem um lead vinculado.');
      return;
    }
    if (!taskTitle.trim()) {
      setTaskError('Descreva o follow-up que precisa ser feito.');
      return;
    }
    if (!taskDueAt) {
      setTaskError('Escolha a data e a hora do follow-up.');
      return;
    }
    setCreatingTask(true);
    setTaskError(null);
    try {
      const dueIso = fromDateTimeLocal(taskDueAt);
      if (Number.isNaN(new Date(dueIso).getTime())) {
        setTaskError('Data inválida. Escolha uma nova data e hora.');
        return;
      }
      const created = await crmService.createTask({
        brandId: brand.id,
        leadId: leadRef.id,
        title: taskTitle.trim(),
        dueAt: dueIso,
        assignedUserId: taskAssignee || null,
      });
      onTasksChange([...tasks, created]);
      setTaskTitle('');
      toast.success('Follow-up agendado', `${created.title} · ${formatDateTime(created.dueAt)}`);
      void onRefresh();
    } catch (error) {
      const message = getErrorMessage(error);
      setTaskError(message);
      toast.error('Não foi possível criar o follow-up', message);
    } finally {
      setCreatingTask(false);
    }
  };

  const handleToggleTask = async (task: Task) => {
    if (togglingTaskId) return;
    setTogglingTaskId(task.id);
    try {
      const updated = await crmService.updateTask(task.id, { completed: !task.completedAt });
      onTasksChange(tasks.map((item) => (item.id === task.id ? updated : item)));
      if (updated.completedAt) toast.success('Follow-up concluído', updated.title);
      void onRefresh();
    } catch (error) {
      toast.error('Não foi possível atualizar o follow-up', getErrorMessage(error));
    } finally {
      setTogglingTaskId(null);
    }
  };

  const tabs: Array<{ key: ContextTab; label: string; icon: LucideIcon; badge?: number }> = [
    { key: 'profile', label: 'Ficha', icon: UserRound },
    { key: 'tasks', label: 'Tarefas', icon: ListChecks, badge: pendingCount },
    { key: 'timeline', label: 'Timeline', icon: History },
  ];

  const statusMeta = CONVERSATION_STATUS_META[conversation.status];
  const aiConfigMode = brand.aiConfig?.mode ?? 'COPILOT';
  const customFields = brand.customFields ?? [];

  return (
    <aside className="context-panel" aria-label="Ficha contextual do atendimento">
      <header className="context-panel__head">
        <div className="context-panel__identity" style={brandAccentStyle(brand.theme.primary)}>
          <p className="kicker">Contexto 360º</p>
          <h2 className="context-panel__name">{contact.name}</h2>
          <p className="context-panel__sub">
            {formatPhone(contact.phone)}
            {contact.email ? ` · ${contact.email}` : ''}
          </p>
        </div>
        <button type="button" className="icon-btn icon-btn--sm context-panel__close" onClick={onClose} aria-label="Fechar ficha contextual" title="Fechar ficha">
          <X size={16} />
        </button>
      </header>

      <div className="context-panel__tabs" role="tablist" aria-label="Seções da ficha">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={`context-tab ${tab === item.key ? 'is-active' : ''}`.trim()}
              onClick={() => setTab(item.key)}
            >
              <Icon size={14} aria-hidden="true" />
              {item.label}
              {item.badge ? <span className="context-tab__badge">{item.badge}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="context-panel__body">
        {tab === 'profile' ? (
          <>
            <section className="context-section">
              <div className="context-section__head">
                <h3 className="context-section__title">Andamento</h3>
                <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span>
              </div>

              <dl className="context-facts">
                <div className="context-fact">
                  <dt>Etapa do funil</dt>
                  <dd>
                    {conversation.stage ? (
                      <span className="context-stage">
                        <span className="context-stage__dot" style={{ background: conversation.stage.color }} aria-hidden="true" />
                        {conversation.stage.name}
                      </span>
                    ) : (
                      <span className="faint">Sem etapa</span>
                    )}
                  </dd>
                </div>
                <div className="context-fact">
                  <dt>Valor estimado</dt>
                  <dd className="mono">{formatCurrency(leadRef?.estimatedValue ?? conversation.estimatedValue ?? 0)}</dd>
                </div>
                <div className="context-fact">
                  <dt>Responsável</dt>
                  <dd>{conversation.assignedUser?.name ?? 'Fila geral'}</dd>
                </div>
                {leadRef ? (
                  <div className="context-fact">
                    <dt>Situação do lead</dt>
                    <dd>{LEAD_STATUS_META[leadRef.status].label}</dd>
                  </div>
                ) : null}
              </dl>

              <div className="context-controls">
                <label className="field">
                  <span className="field__label">Status do atendimento</span>
                  <span className="select-wrap">
                    <select
                      className="select select--sm"
                      value={conversation.status}
                      disabled={patching === 'status'}
                      onChange={(event) => void patchConversation('status', { status: event.target.value as ConversationStatus })}
                    >
                      <option value="OPEN">Em atendimento</option>
                      <option value="WAITING">Aguardando cliente</option>
                      <option value="CLOSED">Encerrada</option>
                    </select>
                    {patching === 'status' ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : null}
                  </span>
                </label>
                <label className="field">
                  <span className="field__label">IA nesta conversa</span>
                  <span className="select-wrap">
                    <select
                      className="select select--sm"
                      value={conversation.aiMode}
                      disabled={patching === 'ai' || aiConfigMode === 'OFF'}
                      title={aiConfigMode === 'OFF' ? 'A IA está desligada nas configurações desta marca.' : undefined}
                      onChange={(event) => void patchConversation('ai', { aiMode: event.target.value as AiMode })}
                    >
                      <option value="AUTO">Automático (IA 24h)</option>
                      <option value="COPILOT">Copiloto</option>
                      <option value="OFF">Desligada</option>
                    </select>
                    {patching === 'ai' ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Bot size={14} aria-hidden="true" />}
                  </span>
                </label>
              </div>
              {aiConfigMode === 'OFF' ? (
                <p className="context-hint">
                  A IA está desligada nas configurações da marca {brand.name}. Ative em Agentes de IA para usar sugestões.
                </p>
              ) : null}

              {leadRef ? (
                <Link href={`/pipelines?brand=${brand.slug}&lead=${leadRef.id}`} className="btn btn--ghost btn--sm context-link">
                  <Kanban size={14} aria-hidden="true" />
                  Abrir no pipeline
                  <ExternalLink size={12} aria-hidden="true" />
                </Link>
              ) : null}
            </section>

            <form className="context-section" onSubmit={(event) => void handleSaveContact(event)}>
              <div className="context-section__head">
                <h3 className="context-section__title">Dados do contato</h3>
                {dirty ? <span className="context-dirty">Alterações não salvas</span> : null}
              </div>

              <div className="form-stack">
                <label className="field">
                  <span className="field__label">Nome completo</span>
                  <input className="input input--sm" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} autoComplete="off" />
                </label>
                <div className="form-grid">
                  <label className="field">
                    <span className="field__label">E-mail</span>
                    <input
                      className="input input--sm"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="nome@email.com"
                      maxLength={180}
                      autoComplete="off"
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">CPF / CNPJ</span>
                    <input
                      className="input input--sm"
                      value={document}
                      onChange={(event) => setDocument(event.target.value)}
                      placeholder="000.000.000-00"
                      maxLength={24}
                      autoComplete="off"
                    />
                  </label>
                </div>
                <label className="field">
                  <span className="field__label">WhatsApp</span>
                  <input className="input input--sm" value={formatPhone(contact.phone)} disabled readOnly />
                  <span className="field__hint">O número é a identidade do contato no WhatsApp e não pode ser alterado.</span>
                </label>
                <div className="field">
                  <span className="field__label">Tags</span>
                  <TagInput value={tags} onChange={setTags} placeholder="Ex.: Lead quente, Indicou amigo" ariaLabel="Tags do contato" />
                </div>
              </div>

              {customFields.length > 0 ? (
                <>
                  <div className="context-divider">
                    <span>Campos de {brand.name}</span>
                  </div>
                  <div className="form-stack">
                    {customFields.map((field) => {
                      const value = customData[field.key] ?? '';
                      if (field.type === 'select') {
                        return (
                          <label className="field" key={field.key}>
                            <span className="field__label">
                              {field.label}
                              {field.required ? <span className="field__optional">obrigatório</span> : null}
                            </span>
                            <span className="select-wrap">
                              <select className="select select--sm" value={value} onChange={(event) => setField(field.key, event.target.value)}>
                                <option value="">Não informado</option>
                                {(field.options ?? []).map((option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                ))}
                                {value && !(field.options ?? []).includes(value) ? <option value={value}>{value}</option> : null}
                              </select>
                            </span>
                          </label>
                        );
                      }
                      if (field.type === 'textarea') {
                        return (
                          <label className="field" key={field.key}>
                            <span className="field__label">{field.label}</span>
                            <textarea
                              className="textarea context-textarea"
                              value={value}
                              onChange={(event) => setField(field.key, event.target.value)}
                              placeholder={field.placeholder}
                              rows={3}
                            />
                          </label>
                        );
                      }
                      return (
                        <label className="field" key={field.key}>
                          <span className="field__label">{field.label}</span>
                          <input
                            className="input input--sm"
                            type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                            value={value}
                            onChange={(event) => setField(field.key, event.target.value)}
                            placeholder={field.placeholder}
                            autoComplete="off"
                          />
                        </label>
                      );
                    })}
                  </div>
                </>
              ) : null}

              <div className="context-divider">
                <span>Endereço · ViaCEP</span>
              </div>
              <div className="context-cep">
                <label className="field context-cep__search">
                  <span className="field__label">CEP</span>
                  <span className="context-cep__row">
                    <input
                      className="input input--sm"
                      value={customData.cep ?? ''}
                      onChange={(event) => {
                        setField('cep', event.target.value);
                        if (cepMessage) setCepMessage(null);
                      }}
                      placeholder="00000-000"
                      inputMode="numeric"
                      maxLength={9}
                      autoComplete="off"
                    />
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleLookupCep()} disabled={cepLoading}>
                      {cepLoading ? <Loader2 size={13} className="is-spinning" aria-hidden="true" /> : <Search size={13} aria-hidden="true" />}
                      Buscar
                    </button>
                  </span>
                </label>
                {cepMessage ? (
                  <p className={`context-cep__msg context-cep__msg--${cepMessage.tone}`} role="status">
                    <MapPin size={12} aria-hidden="true" />
                    {cepMessage.text}
                  </p>
                ) : (
                  <p className="context-hint">Digite o CEP e clique em Buscar para preencher o endereço automaticamente via ViaCEP.</p>
                )}
                <div className="form-grid">
                  <label className="field context-cep__street">
                    <span className="field__label">Endereço</span>
                    <input className="input input--sm" value={customData.endereco ?? ''} onChange={(event) => setField('endereco', event.target.value)} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span className="field__label">Número</span>
                    <input className="input input--sm" value={customData.numero ?? ''} onChange={(event) => setField('numero', event.target.value)} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span className="field__label">Complemento</span>
                    <input className="input input--sm" value={customData.complemento ?? ''} onChange={(event) => setField('complemento', event.target.value)} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span className="field__label">Bairro</span>
                    <input className="input input--sm" value={customData.bairro ?? ''} onChange={(event) => setField('bairro', event.target.value)} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span className="field__label">Cidade</span>
                    <input className="input input--sm" value={customData.cidade ?? ''} onChange={(event) => setField('cidade', event.target.value)} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span className="field__label">UF</span>
                    <input className="input input--sm" value={customData.estado ?? ''} onChange={(event) => setField('estado', event.target.value)} maxLength={2} autoComplete="off" />
                  </label>
                </div>
              </div>

              {contactError ? (
                <p className="form-error" role="alert">
                  {contactError}
                </p>
              ) : null}

              <div className="context-actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={resetContactForm} disabled={savingContact || !dirty}>
                  Descartar
                </button>
                <button type="submit" className="btn btn--primary btn--sm" disabled={savingContact || !dirty}>
                  {savingContact ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
                  {savingContact ? 'Salvando…' : 'Salvar ficha'}
                </button>
              </div>
            </form>
          </>
        ) : null}

        {tab === 'tasks' ? (
          <>
            <section className="context-section">
              <div className="context-section__head">
                <h3 className="context-section__title">Novo follow-up</h3>
                <CalendarClock size={15} aria-hidden="true" className="context-section__icon" />
              </div>
              {!leadRef ? (
                <p className="note-banner">Esta conversa ainda não tem um lead vinculado ao funil, por isso não é possível criar follow-ups.</p>
              ) : (
                <form className="form-stack" onSubmit={(event) => void handleCreateTask(event)}>
                  <label className="field">
                    <span className="field__label">O que precisa ser feito?</span>
                    <input
                      className="input input--sm"
                      value={taskTitle}
                      onChange={(event) => {
                        setTaskTitle(event.target.value);
                        if (taskError) setTaskError(null);
                      }}
                      placeholder="Ex.: Ligar para apresentar a proposta"
                      maxLength={180}
                      autoComplete="off"
                    />
                  </label>
                  <div className="form-grid">
                    <label className="field">
                      <span className="field__label">Quando</span>
                      <input
                        className="input input--sm"
                        type="datetime-local"
                        value={taskDueAt}
                        onChange={(event) => setTaskDueAt(event.target.value)}
                        min={toDateTimeLocal(new Date())}
                      />
                    </label>
                    <label className="field">
                      <span className="field__label">Responsável</span>
                      <span className="select-wrap">
                        <select className="select select--sm" value={taskAssignee} onChange={(event) => setTaskAssignee(event.target.value)}>
                          <option value="">Sem responsável</option>
                          {team.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.id === currentUserId ? `${member.name} (você)` : member.name}
                            </option>
                          ))}
                        </select>
                      </span>
                    </label>
                  </div>
                  {taskError ? (
                    <p className="field__error" role="alert">
                      {taskError}
                    </p>
                  ) : null}
                  <button type="submit" className="btn btn--primary btn--sm btn--block" disabled={creatingTask}>
                    {creatingTask ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    {creatingTask ? 'Agendando…' : 'Agendar follow-up'}
                  </button>
                </form>
              )}
            </section>

            <section className="context-section">
              <div className="context-section__head">
                <h3 className="context-section__title">Agenda do lead</h3>
                <span className="context-count">{pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'}</span>
              </div>
              {sortedTasks.length === 0 ? (
                <div className="context-empty">
                  <ClipboardList size={20} aria-hidden="true" />
                  <p>Nenhum follow-up agendado</p>
                  <span>Crie lembretes para não deixar nenhum lead esfriar.</span>
                </div>
              ) : (
                <ul className="task-list">
                  {sortedTasks.map((task) => {
                    const done = Boolean(task.completedAt);
                    const overdue = isOverdue(task);
                    const busy = togglingTaskId === task.id;
                    return (
                      <li key={task.id} className={`task-item ${done ? 'is-done' : ''} ${overdue ? 'is-overdue' : ''}`.trim()}>
                        <button
                          type="button"
                          className="task-item__check"
                          onClick={() => void handleToggleTask(task)}
                          disabled={busy}
                          aria-pressed={done}
                          aria-label={done ? `Reabrir tarefa: ${task.title}` : `Concluir tarefa: ${task.title}`}
                        >
                          {busy ? <Loader2 size={12} className="is-spinning" aria-hidden="true" /> : done ? <Check size={12} aria-hidden="true" /> : null}
                        </button>
                        <div className="task-item__body">
                          <p className="task-item__title">{task.title}</p>
                          <p className="task-item__meta">
                            <Clock size={11} aria-hidden="true" />
                            <span title={formatDateTime(task.dueAt)}>
                              {done && task.completedAt ? `Concluída em ${formatDateTime(task.completedAt)}` : formatRelative(task.dueAt)}
                            </span>
                            {overdue ? <span className="task-item__late">Atrasada</span> : null}
                            {task.assignedUserName ? <span>· {task.assignedUserName}</span> : null}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : null}

        {tab === 'timeline' ? (
          <section className="context-section">
            <div className="context-section__head">
              <h3 className="context-section__title">Linha do tempo do lead</h3>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void onRefresh()} disabled={refreshing}>
                <RefreshCw size={13} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
                Atualizar
              </button>
            </div>
            {events.length === 0 ? (
              <div className="context-empty">
                <History size={20} aria-hidden="true" />
                <p>Nenhum evento registrado</p>
                <span>Mensagens, notas, mudanças de etapa e follow-ups aparecem aqui automaticamente.</span>
              </div>
            ) : (
              <ol className="timeline">
                {[...events]
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                  .map((event: LeadEvent) => {
                    const Icon = EVENT_ICON[event.eventType] ?? History;
                    return (
                      <li key={event.id} className="timeline__item">
                        <span className="timeline__marker" aria-hidden="true">
                          <Icon size={13} />
                        </span>
                        <div className="timeline__content">
                          <p className="timeline__text">{event.description}</p>
                          <p className="timeline__meta">
                            <time dateTime={event.createdAt} title={formatDateTime(event.createdAt)}>
                              {formatRelative(event.createdAt)}
                            </time>
                            {event.userName ? <span>· {event.userName}</span> : null}
                            {event.userName && event.userId ? null : <span>· Sistema</span>}
                          </p>
                        </div>
                      </li>
                    );
                  })}
              </ol>
            )}
          </section>
        ) : null}
      </div>

      <footer className="context-panel__foot">
        <span>
          Marca: {brand.name} · IA {AI_MODE_META[conversation.aiMode].label}
        </span>
      </footer>
    </aside>
  );
}
