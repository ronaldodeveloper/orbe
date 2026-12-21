'use client';

import { AlertTriangle, Flag, Loader2, Plus, UserRoundPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/modal';
import { TagInput } from '@/components/ui/tag-input';
import { useToast } from '@/hooks/use-toast';
import { formatPhone } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { crmService } from '@/services/crm.service';
import type { Brand, Lead, PipelineStage, TeamMember } from '@/types';

// ── Modal de novo lead ───────────────────────────────────────────────────────
interface NewLeadModalProps {
  open: boolean;
  brand: Brand | null;
  stages: PipelineStage[];
  team: TeamMember[];
  onClose: () => void;
  onCreated: (lead: Lead) => void;
}

const LOSS_SUGGESTIONS = ['Preço acima do orçamento', 'Sem resposta após tentativas', 'Escolheu um concorrente', 'Fora do perfil de cliente', 'Momento inadequado'];

export function NewLeadModal({ open, brand, stages, team, onClose, onCreated }: NewLeadModalProps) {
  const toast = useToast();
  const selectableStages = useMemo(() => stages.filter((stage) => !stage.isLost), [stages]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [document, setDocument] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [stageId, setStageId] = useState('');
  const [assignedUserId, setAssignedUserId] = useState('');
  const [tags, setTags] = useState<string[]>(['Novo lead']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setEmail('');
    setDocument('');
    setEstimatedValue('');
    setStageId(selectableStages[0]?.id ?? '');
    setAssignedUserId('');
    setTags(['Novo lead']);
    setError(null);
    setSubmitting(false);
  }, [open, selectableStages]);

  const phoneDigits = phone.replace(/\D/g, '');
  const valueNumber = estimatedValue.trim() === '' ? 0 : Number(estimatedValue.replace(',', '.'));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!brand || submitting) return;
    if (name.trim().length < 2) {
      setError('Informe o nome completo do lead.');
      return;
    }
    if (phoneDigits.length < 10) {
      setError('Informe um WhatsApp válido com DDD (ex.: 11 98765-4321).');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Informe um e-mail válido ou deixe o campo em branco.');
      return;
    }
    if (!Number.isFinite(valueNumber) || valueNumber < 0) {
      setError('O valor estimado não pode ser negativo.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const lead = await crmService.createLead({
        brandId: brand.id,
        name: name.trim(),
        phone: phoneDigits,
        email: email.trim() || null,
        document: document.trim() || null,
        estimatedValue: valueNumber,
        stageId: stageId || undefined,
        assignedUserId: assignedUserId || null,
        tags,
      });
      toast.success('Lead cadastrado', `${lead.contactName} entrou em “${lead.stageName}”.`);
      onCreated(lead);
      onClose();
    } catch (createError) {
      const message = getErrorMessage(createError);
      setError(message);
      toast.error('Não foi possível cadastrar o lead', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo lead"
      kicker={brand ? `Funil de ${brand.name}` : 'Cadastro manual'}
      subtitle="Cadastre um contato que chegou por outro canal. Ele entra no funil escolhido e já pode receber follow-ups."
      size="lg"
      locked={submitting}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={submitting}>
            Cancelar
          </button>
          <button type="submit" form="new-lead-form" className="btn btn--primary" disabled={submitting || !brand}>
            {submitting ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {submitting ? 'Cadastrando…' : 'Cadastrar lead'}
          </button>
        </>
      }
    >
      <form id="new-lead-form" className="form-stack" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="form-grid">
          <label className="field form-grid__full">
            <span className="field__label">Nome completo</span>
            <input
              className="input"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Ex.: Mariana Duarte"
              maxLength={120}
              autoComplete="off"
              autoFocus
            />
          </label>
          <label className="field">
            <span className="field__label">WhatsApp</span>
            <input
              className="input"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                if (error) setError(null);
              }}
              placeholder="(11) 98765-4321"
              inputMode="tel"
              maxLength={24}
              autoComplete="off"
            />
            <span className="field__hint">{phoneDigits.length >= 10 ? `Será salvo como ${formatPhone(phoneDigits)}` : 'Com DDD. O +55 é adicionado automaticamente.'}</span>
          </label>
          <label className="field">
            <span className="field__label">
              E-mail <span className="field__optional">opcional</span>
            </span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="contato@email.com"
              maxLength={180}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="field__label">
              CPF / CNPJ <span className="field__optional">opcional</span>
            </span>
            <input
              className="input"
              value={document}
              onChange={(event) => setDocument(event.target.value)}
              placeholder="000.000.000-00"
              maxLength={24}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="field__label">
              Valor estimado <span className="field__optional">opcional</span>
            </span>
            <div className="lead-detail__money">
              <span aria-hidden="true">R$</span>
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step={50}
                value={estimatedValue}
                onChange={(event) => setEstimatedValue(event.target.value)}
                placeholder="0"
              />
            </div>
          </label>
          <label className="field">
            <span className="field__label">Etapa inicial</span>
            <span className="select-wrap">
              <select className="select" value={stageId} onChange={(event) => setStageId(event.target.value)}>
                {selectableStages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field">
            <span className="field__label">Responsável</span>
            <span className="select-wrap">
              <select className="select" value={assignedUserId} onChange={(event) => setAssignedUserId(event.target.value)}>
                <option value="">Fila geral (sem responsável)</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} · {ROLE_LABEL[member.role]}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <div className="field form-grid__full">
            <span className="field__label">
              Tags <span className="field__optional">opcional</span>
            </span>
            <TagInput value={tags} onChange={setTags} placeholder="Ex.: Indicação, Plano Pro" max={12} ariaLabel="Tags do novo lead" />
          </div>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

// ── Modal de motivo de perda ─────────────────────────────────────────────────
interface LossReasonModalProps {
  open: boolean;
  leadName: string | null;
  stageName: string | null;
  reason: string;
  loading: boolean;
  onChange: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function LossReasonModal({ open, leadName, stageName, reason, loading, onChange, onConfirm, onClose }: LossReasonModalProps) {
  const valid = reason.trim().length >= 3;
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title="Marcar lead como perdido"
      kicker="Motivo obrigatório"
      subtitle={
        leadName
          ? `Você está movendo ${leadName} para “${stageName ?? 'Perdido'}”. O motivo fica registrado na auditoria e nos relatórios de perda.`
          : undefined
      }
      size="sm"
      locked={loading}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={loading}>
            Cancelar
          </button>
          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={!valid || loading}>
            {loading ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Flag size={15} aria-hidden="true" />}
            {loading ? 'Registrando…' : 'Confirmar perda'}
          </button>
        </>
      }
    >
      <div className="loss-modal">
        <div className="note-banner note-banner--warning">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            <strong>Esta ação muda o status do lead para perdido.</strong> Você poderá reabri-lo movendo-o para outra etapa depois.
          </span>
        </div>

        <label className="field">
          <span className="field__label">
            Por que o lead foi perdido? <span className="field__optional">{reason.trim().length}/500</span>
          </span>
          <textarea
            className="textarea"
            value={reason}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Ex.: Preço acima do orçamento aprovado; cliente adiou a decisão para o próximo trimestre."
            maxLength={500}
            rows={4}
            autoFocus
          />
        </label>

        <div className="loss-modal__chips">
          {LOSS_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={`chip loss-modal__chip ${reason.trim() === suggestion ? 'is-active' : ''}`.trim()}
              onClick={() => onChange(suggestion)}
              disabled={loading}
            >
              {suggestion}
            </button>
          ))}
        </div>

        <p className="context-hint">
          <UserRoundPlus size={12} aria-hidden="true" style={{ display: 'inline', marginRight: 4 }} />
          Dica: registre também uma nota interna na conversa com o contexto completo para o próximo atendente.
        </p>
      </div>
    </Modal>
  );
}
