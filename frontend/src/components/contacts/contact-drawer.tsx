'use client';

import {
  CalendarClock,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Save,
  Search,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Drawer } from '@/components/ui/drawer';
import { TagInput } from '@/components/ui/tag-input';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle } from '@/lib/brand';
import { formatCurrency, formatDateTime, formatPhone } from '@/lib/format';
import { LEAD_STATUS_META } from '@/lib/labels';
import { getErrorMessage } from '@/services/api';
import { crmService } from '@/services/crm.service';
import { integrationsService } from '@/services/integrations.service';
import type { Brand, Contact } from '@/types';

interface ContactDrawerProps {
  open: boolean;
  contact: Contact | null;
  brand: Brand | null;
  onClose: () => void;
  onSaved: (contact: Contact) => void;
}

const ADDRESS_KEYS = ['cep', 'endereco', 'numero', 'complemento', 'bairro', 'cidade', 'estado'] as const;

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

export function ContactDrawer({ open, contact, brand, onClose, onSaved }: ContactDrawerProps) {
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [customData, setCustomData] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [cepLoading, setCepLoading] = useState(false);
  const [cepMessage, setCepMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    if (!contact) return;
    setName(contact.name);
    setEmail(contact.email ?? '');
    setDocNumber(contact.document ?? '');
    setTags(contact.tags ?? []);
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(contact.customData ?? {})) next[key] = stringifyValue(value);
    setCustomData(next);
    setFormError(null);
    setCepMessage(null);
    setSaving(false);
  }, [contact?.id, contact?.updatedAt]);

  const customFields = useMemo(() => brand?.customFields ?? [], [brand]);

  const dirty = useMemo(() => {
    if (!contact) return false;
    if (name.trim() !== contact.name) return true;
    if (email.trim() !== (contact.email ?? '')) return true;
    if (docNumber.trim() !== (contact.document ?? '')) return true;
    const baseTags = contact.tags ?? [];
    if (tags.length !== baseTags.length || tags.some((tag, index) => tag !== baseTags[index])) return true;
    const base = contact.customData ?? {};
    const keys = new Set([...Object.keys(base), ...Object.keys(customData)]);
    for (const key of keys) {
      if (stringifyValue(base[key]) !== (customData[key] ?? '')) return true;
    }
    return false;
  }, [contact, name, email, docNumber, tags, customData]);

  if (!contact) {
    return <Drawer open={false} onClose={onClose} title="Contato">{null}</Drawer>;
  }

  const statusMeta = contact.leadStatus ? LEAD_STATUS_META[contact.leadStatus] : null;
  const primary = contact.brandPrimary ?? brand?.theme.primary ?? '#6366F1';

  const setField = (key: string, value: string) => {
    setCustomData((previous) => ({ ...previous, [key]: value }));
  };

  const handleLookupCep = async () => {
    const digits = (customData.cep ?? '').replace(/\D/g, '');
    if (digits.length !== 8) {
      setCepMessage({ tone: 'danger', text: 'Informe um CEP com 8 dígitos para buscar o endereço.' });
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
        text: `${address.street || 'Endereço'} · ${address.district || 'Bairro'} · ${address.city}/${address.state}`,
      });
    } catch (error) {
      setCepMessage({ tone: 'danger', text: getErrorMessage(error, 'CEP não encontrado. Confira os números e tente novamente.') });
    } finally {
      setCepLoading(false);
    }
  };

  const handleReset = () => {
    setName(contact.name);
    setEmail(contact.email ?? '');
    setDocNumber(contact.document ?? '');
    setTags(contact.tags ?? []);
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(contact.customData ?? {})) next[key] = stringifyValue(value);
    setCustomData(next);
    setFormError(null);
    setCepMessage(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (name.trim().length < 2) {
      setFormError('Informe o nome completo do contato.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Informe um e-mail válido ou deixe o campo em branco.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const merged: Record<string, unknown> = { ...(contact.customData ?? {}) };
      for (const field of customFields) {
        const value = (customData[field.key] ?? '').trim();
        if (field.type === 'number' && value !== '' && Number.isFinite(Number(value.replace(',', '.')))) {
          merged[field.key] = Number(value.replace(',', '.'));
        } else {
          merged[field.key] = value;
        }
      }
      for (const key of ADDRESS_KEYS) {
        if (customData[key] !== undefined) merged[key] = customData[key]!.trim();
      }

      const updated = await crmService.updateContact(contact.id, {
        name: name.trim(),
        email: email.trim() || null,
        document: docNumber.trim() || null,
        tags,
        customData: merged,
      });
      onSaved(updated);
      toast.success('Contato atualizado', `Os dados de ${updated.name} foram salvos.`);
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error('Não foi possível salvar o contato', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      kicker="Ficha do contato"
      title={contact.name}
      subtitle={formatPhone(contact.phone)}
      width={480}
      locked={saving}
      footer={
        <>
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleReset} disabled={saving || !dirty}>
            Descartar
          </button>
          <button type="button" className="btn btn--primary" onClick={() => (window.document.getElementById('contact-drawer-form') as HTMLFormElement | null)?.requestSubmit()} disabled={saving || !dirty}>
            {saving ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
            {saving ? 'Salvando…' : 'Salvar contato'}
          </button>
        </>
      }
    >
      <form id="contact-drawer-form" className="contact-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="lead-detail__hero" style={brandAccentStyle(primary)}>
          <Avatar name={contact.name} size="lg" tone="accent" accent={primary} />
          <div className="lead-detail__hero-text">
            <p className="lead-detail__name">{contact.name}</p>
            <p className="lead-detail__phone">
              <Phone size={12} aria-hidden="true" />
              {formatPhone(contact.phone)}
            </p>
            <div className="lead-detail__badges">
              {statusMeta ? <span className={`badge badge--${statusMeta.tone}`}>{statusMeta.label}</span> : null}
              {contact.brandName ? (
                <span className="brand-pill">
                  <span className="brand-pill__dot" style={{ background: primary }} aria-hidden="true" />
                  {contact.brandName}
                </span>
              ) : null}
              {contact.stageName ? (
                <span className="chip">
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: contact.stageColor ?? primary }} aria-hidden="true" />
                  {contact.stageName}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <dl className="contact-facts">
          <div>
            <dt>Valor estimado</dt>
            <dd className="mono">{contact.estimatedValue ? formatCurrency(contact.estimatedValue) : '—'}</dd>
          </div>
          <div>
            <dt>
              <UserRound size={11} aria-hidden="true" /> Responsável
            </dt>
            <dd>{contact.assignedUserName ?? 'Fila geral'}</dd>
          </div>
          <div>
            <dt>
              <CalendarClock size={11} aria-hidden="true" /> Criado em
            </dt>
            <dd>{formatDateTime(contact.createdAt)}</dd>
          </div>
          <div>
            <dt>Última atualização</dt>
            <dd>{formatDateTime(contact.updatedAt)}</dd>
          </div>
        </dl>

        {contact.leadStatus && contact.brandSlug ? (
          <Link
            href={`/pipelines?brand=${contact.brandSlug}`}
            className="btn btn--ghost btn--sm contact-form__pipeline-link"
            onClick={() => {
              if (!saving) onClose();
            }}
          >
            <ExternalLink size={13} aria-hidden="true" />
            Ver funil de {contact.brandName ?? 'da marca'}
          </Link>
        ) : null}

        <div className="context-divider">
          <span>Dados básicos</span>
        </div>

        <div className="form-stack">
          <label className="field">
            <span className="field__label">Nome completo</span>
            <input
              className="input"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (formError) setFormError(null);
              }}
              maxLength={120}
              autoComplete="off"
            />
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">E-mail</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="nome@email.com"
                maxLength={180}
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span className="field__label">CPF / CNPJ</span>
              <input
                className="input"
                value={docNumber}
                onChange={(event) => setDocNumber(event.target.value)}
                placeholder="000.000.000-00"
                maxLength={24}
                autoComplete="off"
              />
            </label>
          </div>
          <label className="field">
            <span className="field__label">WhatsApp</span>
            <input className="input" value={formatPhone(contact.phone)} disabled readOnly />
            <span className="field__hint">O número é a identidade do contato no WhatsApp e não pode ser alterado.</span>
          </label>
          <div className="field">
            <span className="field__label">Tags</span>
            <TagInput value={tags} onChange={setTags} placeholder="Ex.: Lead quente, Indicou amigo" max={20} ariaLabel="Tags do contato" />
          </div>
        </div>

        {customFields.length > 0 ? (
          <>
            <div className="context-divider">
              <span>Campos de {brand?.name ?? contact.brandName ?? 'marca'}</span>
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
                        <select className="select" value={value} onChange={(event) => setField(field.key, event.target.value)}>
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
                      className="input"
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
          <label className="field">
            <span className="field__label">CEP</span>
            <span className="context-cep__row">
              <input
                className="input"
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
            <p className="context-hint">Preencha o CEP e busque para completar endereço, bairro e cidade automaticamente.</p>
          )}
          <div className="form-grid">
            <label className="field context-cep__street">
              <span className="field__label">Endereço</span>
              <input className="input" value={customData.endereco ?? ''} onChange={(event) => setField('endereco', event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span className="field__label">Número</span>
              <input className="input" value={customData.numero ?? ''} onChange={(event) => setField('numero', event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span className="field__label">Complemento</span>
              <input className="input" value={customData.complemento ?? ''} onChange={(event) => setField('complemento', event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span className="field__label">Bairro</span>
              <input className="input" value={customData.bairro ?? ''} onChange={(event) => setField('bairro', event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span className="field__label">Cidade</span>
              <input className="input" value={customData.cidade ?? ''} onChange={(event) => setField('cidade', event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span className="field__label">UF</span>
              <input className="input" value={customData.estado ?? ''} onChange={(event) => setField('estado', event.target.value)} maxLength={2} autoComplete="off" />
            </label>
          </div>
        </div>

        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        {dirty ? <p className="context-hint">Você tem alterações não salvas neste contato.</p> : null}
      </form>
    </Drawer>
  );
}
