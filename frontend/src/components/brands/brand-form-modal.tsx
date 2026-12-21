'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { useToast } from '@/hooks/use-toast';
import { brandStyle, isHexColor, readableInk } from '@/lib/brand';
import { getErrorMessage } from '@/services/api';
import { brandsService } from '@/services/brands.service';
import type { Brand, CustomFieldSchema, CustomFieldType } from '@/types';

interface BrandFormModalProps {
  open: boolean;
  /** Marca em edição; null para cadastrar uma nova. */
  brand: Brand | null;
  onClose: () => void;
  onSaved: (brand: Brand, mode: 'created' | 'updated') => void;
}

interface PalettePreset {
  name: string;
  primary: string;
  secondary: string;
}

const PRESETS: PalettePreset[] = [
  { name: 'Esmeralda', primary: '#10B981', secondary: '#047857' },
  { name: 'Índigo', primary: '#6366F1', secondary: '#4338CA' },
  { name: 'Céu', primary: '#0EA5E9', secondary: '#1D4ED8' },
  { name: 'Laranja', primary: '#F97316', secondary: '#EA580C' },
  { name: 'Violeta', primary: '#8B5CF6', secondary: '#6D28D9' },
  { name: 'Rosa', primary: '#EC4899', secondary: '#BE185D' },
  { name: 'Turquesa', primary: '#14B8A6', secondary: '#0F766E' },
  { name: 'Âmbar', primary: '#F59E0B', secondary: '#B45309' },
];

const FIELD_TYPES: Array<{ value: CustomFieldType; label: string }> = [
  { value: 'text', label: 'Texto curto' },
  { value: 'textarea', label: 'Texto longo' },
  { value: 'select', label: 'Seleção' },
  { value: 'date', label: 'Data' },
  { value: 'number', label: 'Número' },
];

interface FieldDraft {
  uid: string;
  key: string;
  label: string;
  type: CustomFieldType;
  optionsText: string;
  placeholder: string;
  required: boolean;
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function keyify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function blankField(): FieldDraft {
  return {
    uid: `field-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    key: '',
    label: '',
    type: 'text',
    optionsText: '',
    placeholder: '',
    required: false,
  };
}

export function BrandFormModal({ open, brand, onClose, onSaved }: BrandFormModalProps) {
  const toast = useToast();
  const editing = Boolean(brand);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [primary, setPrimary] = useState('#6366F1');
  const [secondary, setSecondary] = useState('#4338CA');
  const [isActive, setIsActive] = useState(true);
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(brand?.name ?? '');
    setSlug(brand?.slug ?? '');
    setSlugTouched(Boolean(brand));
    setPrimary(brand?.theme.primary ?? '#6366F1');
    setSecondary(brand?.theme.secondary ?? '#4338CA');
    setIsActive(brand?.isActive ?? true);
    setFields([]);
    setFormError(null);
    setSubmitting(false);
  }, [open, brand?.id]);

  const previewTheme = useMemo(
    () => ({
      primary: isHexColor(primary) ? primary : '#6366F1',
      secondary: isHexColor(secondary) ? secondary : isHexColor(primary) ? primary : '#4338CA',
    }),
    [primary, secondary],
  );

  const contrastSafe = readableInk(previewTheme.primary) === '#FFFFFF';
  const primaryValid = isHexColor(primary);
  const secondaryValid = isHexColor(secondary);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched && !editing) {
      setSlug(slugify(value));
    }
    if (formError) setFormError(null);
  };

  const applyPreset = (preset: PalettePreset) => {
    setPrimary(preset.primary);
    setSecondary(preset.secondary);
    if (formError) setFormError(null);
  };

  const updateFieldDraft = (uid: string, patch: Partial<FieldDraft>) => {
    setFields((previous) => previous.map((field) => (field.uid === uid ? { ...field, ...patch } : field)));
    if (formError) setFormError(null);
  };

  const validateFields = (): CustomFieldSchema[] | string => {
    const parsed: CustomFieldSchema[] = [];
    const seenKeys = new Set<string>();
    for (let index = 0; index < fields.length; index += 1) {
      const field = fields[index]!;
      const label = field.label.trim();
      const key = (field.key.trim() || keyify(label)).toLowerCase();
      if (!label) return `O campo ${index + 1} precisa de um rótulo.`;
      if (!/^[a-z0-9_]+$/.test(key)) {
        return `A chave do campo “${label}” deve usar apenas letras minúsculas, números e _ (sem espaços ou acentos).`;
      }
      if (seenKeys.has(key)) return `A chave “${key}” está repetida. Cada campo precisa de uma chave única.`;
      if (key === 'cep' || key === 'endereco' || key === 'numero' || key === 'complemento' || key === 'bairro' || key === 'cidade' || key === 'estado') {
        return `A chave “${key}” é reservada para o bloco de endereço (ViaCEP). Escolha outro nome.`;
      }
      seenKeys.add(key);
      const options = field.optionsText
        .split(',')
        .map((option) => option.trim())
        .filter(Boolean);
      if (field.type === 'select' && options.length === 0) {
        return `O campo “${label}” é uma seleção e precisa de ao menos uma opção separada por vírgula.`;
      }
      const schema: CustomFieldSchema = {
        key,
        label,
        type: field.type,
        ...(field.type === 'select' ? { options } : {}),
        ...(field.placeholder.trim() ? { placeholder: field.placeholder.trim() } : {}),
        ...(field.required ? { required: true } : {}),
      };
      parsed.push(schema);
    }
    return parsed;
  };

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (submitting) return;
    if (name.trim().length < 2) {
      setFormError('O nome da marca precisa de ao menos 2 caracteres.');
      return;
    }
    if (slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
      setFormError('O slug deve conter apenas letras minúsculas, números e hífens (ex.: minha-marca).');
      return;
    }
    if (!primaryValid) {
      setFormError('Informe uma cor primária hexadecimal válida (ex.: #6366F1).');
      return;
    }
    if (!secondaryValid) {
      setFormError('Informe uma cor secundária hexadecimal válida (ex.: #4338CA).');
      return;
    }

    let parsedFields: CustomFieldSchema[] = [];
    if (!editing) {
      const result = validateFields();
      if (typeof result === 'string') {
        setFormError(result);
        return;
      }
      parsedFields = result;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (brand) {
        const updated = await brandsService.update(brand.id, {
          name: name.trim(),
          slug: slug.trim(),
          primary: primary.toUpperCase(),
          secondary: secondary.toUpperCase(),
          isActive,
        });
        onSaved(updated, 'updated');
        toast.success('Marca atualizada', `${updated.name} · tema e dados salvos. O Modo Foco já usa a nova paleta.`);
      } else {
        const created = await brandsService.create({
          name: name.trim(),
          ...(slug.trim() ? { slug: slug.trim() } : {}),
          primary: primary.toUpperCase(),
          secondary: secondary.toUpperCase(),
          ...(parsedFields.length > 0 ? { customFields: parsedFields } : {}),
        });
        onSaved(created, 'created');
        toast.success('Marca criada', `${created.name} já pode receber canais, funil e agente de IA.`);
      }
      onClose();
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(editing ? 'Não foi possível atualizar a marca' : 'Não foi possível criar a marca', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={editing ? `Editar ${brand?.name ?? 'marca'}` : 'Nova marca'}
      kicker={editing ? 'Identidade & tema' : 'Expansão do ecossistema'}
      subtitle={
        editing
          ? 'Ajuste nome, endereço e paleta. As mudanças de cor valem imediatamente para botões, bolhas e Modo Foco.'
          : 'Crie uma nova marca com paleta própria. Depois você configura canais, agente de IA e o funil comercial.'
      }
      size="lg"
      locked={submitting}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={submitting}>
            Cancelar
          </button>
          <button type="submit" form="brand-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : editing ? <Save size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {submitting ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar marca'}
          </button>
        </>
      }
    >
      <form id="brand-form" className="brand-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="brand-form__preview" style={brandStyle(previewTheme)}>
          <div className="brand-form__preview-orb" aria-hidden="true">
            <OrbitalMark size={30} />
          </div>
          <div className="brand-form__preview-text">
            <span className="brand-form__preview-kicker">Pré-visualização do tema</span>
            <strong>{name.trim() || 'Nome da marca'}</strong>
            <span className="brand-form__preview-slug">/{slug.trim() || 'slug-da-marca'}</span>
          </div>
          <div className="brand-form__preview-actions">
            <span className="brand-form__preview-btn brand-form__preview-btn--primary">Botão primário</span>
            <span className="brand-form__preview-btn brand-form__preview-btn--soft">Ação suave</span>
          </div>
          <div className="brand-form__preview-glow" aria-hidden="true" />
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Nome da marca</span>
            <input
              className="input"
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              placeholder="Ex.: Aurora Viagens"
              maxLength={80}
              autoComplete="off"
              autoFocus
            />
          </label>
          <label className="field">
            <span className="field__label">
              Slug <span className="field__optional">usado em links e no Modo Foco</span>
            </span>
            <input
              className="input"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(slugify(event.target.value));
                if (formError) setFormError(null);
              }}
              placeholder="aurora-viagens"
              maxLength={48}
              autoComplete="off"
            />
            <span className="field__hint">Apenas letras minúsculas, números e hífens.</span>
          </label>
        </div>

        <section className="brand-form__section" aria-label="Paleta da marca">
          <div className="brand-form__section-head">
            <h3 className="brand-form__section-title">Paleta da marca</h3>
            <span className={`brand-form__contrast ${contrastSafe ? 'is-ok' : 'is-dark'}`}>
              <Check size={11} aria-hidden="true" />
              {contrastSafe ? 'Texto claro sobre a cor primária' : 'Texto escuro sobre a cor primária'}
            </span>
          </div>

          <div className="brand-form__colors">
            <div className="brand-form__color">
              <span className="field__label">Cor primária</span>
              <div className="brand-form__color-row">
                <label className="brand-form__picker" style={{ background: primaryValid ? primary : '#334155' }} title="Escolher cor primária">
                  <input
                    type="color"
                    value={primaryValid ? primary : '#6366F1'}
                    onChange={(event) => {
                      setPrimary(event.target.value.toUpperCase());
                      if (formError) setFormError(null);
                    }}
                    aria-label="Selecionar cor primária"
                  />
                </label>
                <input
                  className="input brand-form__hex mono"
                  value={primary}
                  onChange={(event) => {
                    setPrimary(event.target.value.startsWith('#') ? event.target.value.toUpperCase() : `#${event.target.value.toUpperCase()}`);
                    if (formError) setFormError(null);
                  }}
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  aria-label="Código hexadecimal da cor primária"
                />
              </div>
            </div>
            <div className="brand-form__color">
              <span className="field__label">Cor secundária</span>
              <div className="brand-form__color-row">
                <label className="brand-form__picker" style={{ background: secondaryValid ? secondary : '#334155' }} title="Escolher cor secundária">
                  <input
                    type="color"
                    value={secondaryValid ? secondary : '#4338CA'}
                    onChange={(event) => {
                      setSecondary(event.target.value.toUpperCase());
                      if (formError) setFormError(null);
                    }}
                    aria-label="Selecionar cor secundária"
                  />
                </label>
                <input
                  className="input brand-form__hex mono"
                  value={secondary}
                  onChange={(event) => {
                    setSecondary(event.target.value.startsWith('#') ? event.target.value.toUpperCase() : `#${event.target.value.toUpperCase()}`);
                    if (formError) setFormError(null);
                  }}
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  aria-label="Código hexadecimal da cor secundária"
                />
              </div>
            </div>
          </div>

          <div className="brand-form__presets">
            <span className="field__hint">Paletas sugeridas</span>
            <div className="brand-form__preset-list">
              {PRESETS.map((preset) => {
                const active =
                  primary.toUpperCase() === preset.primary && secondary.toUpperCase() === preset.secondary;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    className={`brand-preset ${active ? 'is-active' : ''}`.trim()}
                    onClick={() => applyPreset(preset)}
                    aria-pressed={active}
                    title={`${preset.name} · ${preset.primary} / ${preset.secondary}`}
                  >
                    <span className="brand-preset__swatch" style={{ background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})` }} aria-hidden="true" />
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {editing && brand ? (
          <div className="brand-form__status-row">
            <div>
              <strong>Marca ativa</strong>
              <p className="field__hint">Marcas pausadas continuam com histórico preservado, mas ficam sinalizadas na operação.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Marca ativa"
              className={`switch ${isActive ? 'is-on' : ''}`.trim()}
              onClick={() => setIsActive((value) => !value)}
            />
          </div>
        ) : (
          <section className="brand-form__section" aria-label="Campos personalizados">
            <div className="brand-form__section-head">
              <div>
                <h3 className="brand-form__section-title">Campos personalizados da ficha</h3>
                <p className="field__hint">Definem os dados que o time preenche na ficha do contato desta marca. Podem ser adicionados depois apenas na criação.</p>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setFields((previous) => [...previous, blankField()])}
                disabled={fields.length >= 40}
              >
                <Plus size={14} aria-hidden="true" />
                Adicionar campo
              </button>
            </div>

            {fields.length === 0 ? (
              <div className="brand-form__fields-empty">
                <p>Nenhum campo personalizado por enquanto.</p>
                <span>Exemplos: “Plano de interesse” (seleção), “Número de unidades” (número), “Observações” (texto longo).</span>
              </div>
            ) : (
              <ul className="brand-field-list">
                {fields.map((field, index) => (
                  <li key={field.uid} className="brand-field-row">
                    <div className="brand-field-row__head">
                      <span className="brand-field-row__index">Campo {String(index + 1).padStart(2, '0')}</span>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm brand-field-row__remove"
                        onClick={() => setFields((previous) => previous.filter((item) => item.uid !== field.uid))}
                        aria-label={`Remover campo ${index + 1}`}
                        title="Remover campo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="form-grid">
                      <label className="field">
                        <span className="field__label">Rótulo</span>
                        <input
                          className="input input--sm"
                          value={field.label}
                          onChange={(event) => updateFieldDraft(field.uid, { label: event.target.value })}
                          placeholder="Ex.: Plano de interesse"
                          maxLength={80}
                          autoComplete="off"
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">
                          Chave <span className="field__optional">para a API</span>
                        </span>
                        <input
                          className="input input--sm mono"
                          value={field.key}
                          onChange={(event) => updateFieldDraft(field.uid, { key: keyify(event.target.value) })}
                          onBlur={() => {
                            if (!field.key.trim() && field.label.trim()) updateFieldDraft(field.uid, { key: keyify(field.label) });
                          }}
                          placeholder={keyify(field.label) || 'plano_interesse'}
                          maxLength={48}
                          autoComplete="off"
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">Tipo</span>
                        <span className="select-wrap">
                          <select
                            className="select select--sm"
                            value={field.type}
                            onChange={(event) => updateFieldDraft(field.uid, { type: event.target.value as CustomFieldType })}
                          >
                            {FIELD_TYPES.map((type) => (
                              <option key={type.value} value={type.value}>
                                {type.label}
                              </option>
                            ))}
                          </select>
                        </span>
                      </label>
                      <label className="field">
                        <span className="field__label">
                          Placeholder <span className="field__optional">opcional</span>
                        </span>
                        <input
                          className="input input--sm"
                          value={field.placeholder}
                          onChange={(event) => updateFieldDraft(field.uid, { placeholder: event.target.value })}
                          placeholder="Texto de ajuda dentro do campo"
                          maxLength={120}
                          autoComplete="off"
                        />
                      </label>
                      {field.type === 'select' ? (
                        <label className="field form-grid__full">
                          <span className="field__label">Opções (separadas por vírgula)</span>
                          <input
                            className="input input--sm"
                            value={field.optionsText}
                            onChange={(event) => updateFieldDraft(field.uid, { optionsText: event.target.value })}
                            placeholder="Ex.: Essencial, Performance, Enterprise"
                            autoComplete="off"
                          />
                        </label>
                      ) : null}
                    </div>
                    <label className="brand-field-row__required">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(event) => updateFieldDraft(field.uid, { required: event.target.checked })}
                      />
                      <span>Campo obrigatório na ficha</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
