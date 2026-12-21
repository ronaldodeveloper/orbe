'use client';

import { CalendarClock, ExternalLink, Flag, Loader2, Phone, Save, Trophy, UserRound, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Drawer } from '@/components/ui/drawer';
import { brandAccentStyle } from '@/lib/brand';
import { formatCurrency, formatDateTime, formatPhone } from '@/lib/format';
import { LEAD_STATUS_META, ROLE_LABEL } from '@/lib/labels';
import type { Brand, Lead, PipelineStage, TeamMember } from '@/types';

interface LeadDrawerProps {
  open: boolean;
  lead: Lead | null;
  brand: Brand | null;
  stages: PipelineStage[];
  team: TeamMember[];
  saving: boolean;
  onClose: () => void;
  onRequestStageChange: (lead: Lead, stageId: string) => void;
  onSave: (lead: Lead, input: { estimatedValue: number; assignedUserId: string | null }) => Promise<boolean>;
}

export function LeadDrawer({
  open,
  lead,
  brand,
  stages,
  team,
  saving,
  onClose,
  onRequestStageChange,
  onSave,
}: LeadDrawerProps) {
  const [value, setValue] = useState('');
  const [assignee, setAssignee] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!lead) return;
    setValue(String(lead.estimatedValue ?? 0));
    setAssignee(lead.assignedUserId ?? '');
    setFormError(null);
  }, [lead?.id, lead?.estimatedValue, lead?.assignedUserId]);

  const statusMeta = lead ? LEAD_STATUS_META[lead.status] : null;
  const parsedValue = Number(value.replace(',', '.'));
  const valueValid = value.trim() !== '' && Number.isFinite(parsedValue) && parsedValue >= 0;
  const dirty = lead
    ? Math.abs((valueValid ? parsedValue : -1) - lead.estimatedValue) > 0.001 || assignee !== (lead.assignedUserId ?? '')
    : false;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!lead) return;
    if (!valueValid) {
      setFormError('Informe um valor estimado válido (maior ou igual a zero).');
      return;
    }
    setFormError(null);
    await onSave(lead, { estimatedValue: Math.round(parsedValue * 100) / 100, assignedUserId: assignee || null });
  };

  return (
    <Drawer
      open={open && Boolean(lead)}
      onClose={onClose}
      kicker="Detalhes do lead"
      title={lead?.contactName ?? 'Lead'}
      subtitle={lead ? formatPhone(lead.contactPhone) : undefined}
      width={470}
      locked={saving}
      footer={
        lead ? (
          <>
            <Link href={`/contacts?brand=${brand?.slug ?? ''}&search=${encodeURIComponent(lead.contactPhone)}`} className="btn btn--ghost btn--sm">
              <ExternalLink size={14} aria-hidden="true" />
              Ver contato
            </Link>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                const form = document.getElementById('lead-drawer-form') as HTMLFormElement | null;
                form?.requestSubmit();
              }}
              disabled={saving || !dirty}
            >
              {saving ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
              {saving ? 'Salvando…' : 'Salvar alterações'}
            </button>
          </>
        ) : null
      }
    >
      {lead && brand ? (
        <form id="lead-drawer-form" className="lead-detail" onSubmit={(event) => void handleSubmit(event)}>
          <div className="lead-detail__hero" style={brandAccentStyle(brand.theme.primary)}>
            <Avatar name={lead.contactName} size="lg" tone="accent" accent={brand.theme.primary} />
            <div className="lead-detail__hero-text">
              <p className="lead-detail__name">{lead.contactName}</p>
              <p className="lead-detail__phone">
                <Phone size={12} aria-hidden="true" />
                {formatPhone(lead.contactPhone)}
              </p>
              <div className="lead-detail__badges">
                {statusMeta ? <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span> : null}
                <span className="brand-pill">
                  <span className="brand-pill__dot" aria-hidden="true" />
                  {brand.name}
                </span>
              </div>
            </div>
          </div>

          {lead.contactTags.length > 0 ? (
            <div className="lead-detail__tags">
              {lead.contactTags.map((tag) => (
                <span key={tag} className="chip">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          {lead.status === 'LOST' && lead.lossReason ? (
            <div className="note-banner note-banner--danger lead-detail__loss">
              <Flag size={14} aria-hidden="true" />
              <span>
                <strong>Motivo de perda:</strong> {lead.lossReason}
              </span>
            </div>
          ) : null}

          <div className="lead-detail__section">
            <h3 className="lead-detail__section-title">Etapa no funil</h3>
            <div className="lead-detail__stage-select">
              <span className="lead-detail__stage-dot" style={{ background: lead.stageColor }} aria-hidden="true" />
              <span className="select-wrap" style={{ flex: 1 }}>
                <select
                  className="select"
                  value={lead.stageId}
                  disabled={saving}
                  onChange={(event) => {
                    const target = event.target.value;
                    if (target && target !== lead.stageId) onRequestStageChange(lead, target);
                  }}
                  aria-label="Etapa do lead"
                >
                  {stages.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.name}
                      {stage.isWon ? ' (ganho)' : stage.isLost ? ' (perda)' : ''}
                    </option>
                  ))}
                </select>
              </span>
            </div>
            <div className="lead-detail__stage-legend">
              {stages.map((stage) => (
                <span
                  key={stage.id}
                  className={`lead-detail__stage-chip ${stage.id === lead.stageId ? 'is-current' : ''}`.trim()}
                  title={stage.isWon ? 'Etapa de ganho' : stage.isLost ? 'Etapa de perda' : undefined}
                >
                  {stage.isWon ? <Trophy size={10} aria-hidden="true" /> : stage.isLost ? <XCircle size={10} aria-hidden="true" /> : null}
                  {stage.name}
                </span>
              ))}
            </div>
            <p className="field__hint">Mudar para uma etapa de perda exige informar o motivo. Arrastar no quadro também funciona.</p>
          </div>

          <div className="lead-detail__section">
            <h3 className="lead-detail__section-title">Negociação</h3>
            <div className="form-grid">
              <label className="field">
                <span className="field__label">Valor estimado</span>
                <div className="lead-detail__money">
                  <span aria-hidden="true">R$</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={50}
                    value={value}
                    onChange={(event) => {
                      setValue(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="0"
                  />
                </div>
                <span className="field__hint">{valueValid ? formatCurrency(parsedValue, true) : 'Informe um valor válido'}</span>
              </label>

              <label className="field">
                <span className="field__label">Responsável</span>
                <span className="select-wrap">
                  <select className="select" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                    <option value="">Fila geral (sem responsável)</option>
                    {team.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} · {ROLE_LABEL[member.role]}
                      </option>
                    ))}
                    {assignee && !team.some((member) => member.id === assignee) ? (
                      <option value={assignee}>{lead.assignedUserName ?? 'Responsável atual'}</option>
                    ) : null}
                  </select>
                </span>
                <span className="field__hint">O responsável recebe o lead no painel e nas notificações da marca.</span>
              </label>
            </div>
            {formError ? (
              <p className="field__error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>

          <div className="lead-detail__section">
            <h3 className="lead-detail__section-title">Histórico do registro</h3>
            <dl className="lead-detail__facts">
              <div>
                <dt>
                  <CalendarClock size={12} aria-hidden="true" /> Criado em
                </dt>
                <dd>{formatDateTime(lead.createdAt)}</dd>
              </div>
              <div>
                <dt>
                  <UserRound size={12} aria-hidden="true" /> Última atualização
                </dt>
                <dd>{formatDateTime(lead.updatedAt)}</dd>
              </div>
            </dl>
            <p className="field__hint">O histórico completo de mensagens, notas e mudanças de etapa fica na ficha da conversa, na Torre de Controle.</p>
          </div>
        </form>
      ) : null}
    </Drawer>
  );
}
