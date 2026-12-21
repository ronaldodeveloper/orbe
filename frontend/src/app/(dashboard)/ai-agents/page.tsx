'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  BrainCircuit,
  Check,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import { BrandTabs } from '@/components/ui/brand-tabs';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { brandAccentStyle } from '@/lib/brand';
import { formatDateTime } from '@/lib/format';
import { AI_MODE_META } from '@/lib/labels';
import { canManageAi } from '@/lib/permissions';
import { getErrorMessage } from '@/services/api';
import { brandsService } from '@/services/brands.service';
import type { AiConfig, AiMode, Brand } from '@/types';

const TONES = ['Consultivo e direto', 'Consultivo', 'Acolhedor', 'Direto ao ponto', 'Formal', 'Descontraído', 'Técnico'];

const MODE_ICONS: Record<AiMode, typeof Zap> = {
  AUTO: Zap,
  COPILOT: Wand2,
  OFF: Lock,
};

const MODE_LONG: Record<AiMode, string> = {
  AUTO: 'A IA responde sozinha os primeiros contatos e faz a triagem 24 horas por dia. Quando identifica intenção de compra, dúvida sensível ou pedido de humano, transfere para o time.',
  COPILOT: 'A IA não envia nada sozinha. Ela lê o histórico e sugere a próxima resposta para o atendente revisar, editar e enviar com um clique.',
  OFF: 'Nenhuma sugestão ou resposta automática é gerada para esta marca. O atendimento é 100% humano e o botão de IA no chat fica indisponível.',
};

function toForm(config: AiConfig | undefined): AiConfig {
  return {
    mode: config?.mode ?? 'COPILOT',
    systemPrompt: config?.systemPrompt ?? '',
    knowledgeBase: config?.knowledgeBase ?? '',
    handoffRules: config?.handoffRules ?? '',
    tone: config?.tone ?? 'Consultivo',
  };
}

function sameConfig(a: AiConfig, b: AiConfig): boolean {
  return (
    a.mode === b.mode &&
    a.systemPrompt === b.systemPrompt &&
    a.knowledgeBase === b.knowledgeBase &&
    a.handoffRules === b.handoffRules &&
    a.tone === b.tone
  );
}

export default function AiAgentsPage() {
  const { user, brands, replaceBrand } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const canEdit = canManageAi(user?.role);

  const [slugParam, setSlugParam] = useState<string | null>(null);
  const [paramsLoaded, setParamsLoaded] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSlugParam(params.get('brand'));
    setParamsLoaded(true);
  }, []);

  const selectedBrand = useMemo<Brand | null>(() => {
    if (brands.length === 0) return null;
    return brands.find((brand) => brand.slug === slugParam) ?? brands[0] ?? null;
  }, [brands, slugParam]);

  const savedConfig = useMemo<AiConfig>(() => toForm(selectedBrand?.aiConfig), [selectedBrand]);

  const [form, setForm] = useState<AiConfig>(() => toForm(selectedBrand?.aiConfig));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sempre que a marca selecionada (ou sua configuração persistida) muda, recarrega o formulário.
  useEffect(() => {
    setForm(toForm(selectedBrand?.aiConfig));
    setFormError(null);
  }, [selectedBrand?.id, selectedBrand?.updatedAt]);

  const dirty = !sameConfig(form, savedConfig);

  const updateField = <K extends keyof AiConfig>(key: K, value: AiConfig[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (formError) setFormError(null);
  };

  const changeBrand = (value: string | 'all', brand: Brand | null) => {
    if (!brand) return;
    if (dirty && !window.confirm('Há alterações não salvas nesta configuração. Deseja descartá-las e trocar de marca?')) return;
    setSlugParam(brand.slug);
    router.replace(`/ai-agents?brand=${brand.slug}`, { scroll: false });
  };

  const handleReset = useCallback(() => {
    setForm(toForm(selectedBrand?.aiConfig));
    setFormError(null);
  }, [selectedBrand]);

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!selectedBrand || saving) return;
    if (form.tone.trim().length === 0) {
      setFormError('Informe um tom de voz para o agente (ex.: Consultivo e direto).');
      return;
    }
    if (form.tone.trim().length > 40) {
      setFormError('O tom de voz deve ter no máximo 40 caracteres.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const updated = await brandsService.updateAiConfig(selectedBrand.id, {
        mode: form.mode,
        systemPrompt: form.systemPrompt.trim(),
        knowledgeBase: form.knowledgeBase.trim(),
        handoffRules: form.handoffRules.trim(),
        tone: form.tone.trim(),
      });
      replaceBrand(updated);
      setForm(toForm(updated.aiConfig));
      toast.success(
        'Agente de IA atualizado',
        `${updated.name} agora opera em modo ${AI_MODE_META[updated.aiConfig.mode].label.toLowerCase()}.`,
      );
    } catch (saveError) {
      const message = getErrorMessage(saveError);
      setFormError(message);
      toast.error('Não foi possível salvar a configuração de IA', message);
    } finally {
      setSaving(false);
    }
  };

  if (!paramsLoaded) {
    return (
      <div className="page">
        <PageLoader label="Carregando agente de IA…" />
      </div>
    );
  }

  if (!selectedBrand) {
    return (
      <div className="page">
        <div className="card contacts-state">
          <EmptyState
            icon={BrainCircuit}
            title="Nenhuma marca disponível"
            description="Seu perfil ainda não tem marcas atribuídas para configurar a IA."
          />
        </div>
      </div>
    );
  }

  const savedMode = AI_MODE_META[savedConfig.mode];
  const formMode = AI_MODE_META[form.mode];

  return (
    <div className="page ai-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <Sparkles size={13} aria-hidden="true" />
            Agentes de IA
          </p>
          <h1 className="page-header__title">
            Uma IA que conhece cada <em>marca</em>.
          </h1>
          <p className="page-header__description">
            Defina como o agente virtual pensa, o que sabe sobre {selectedBrand.name} e quando deve passar a conversa para
            uma pessoa. As configurações valem para todas as conversas da marca.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={handleReset}
            disabled={!dirty || saving || !canEdit}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Descartar alterações
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              (window.document.getElementById('ai-config-form') as HTMLFormElement | null)?.requestSubmit();
            }}
            disabled={!dirty || saving || !canEdit}
            title={!canEdit ? 'Apenas Super Admin e Gestor podem alterar a IA' : undefined}
          >
            {saving ? <Loader2 size={15} className="is-spinning" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
            {saving ? 'Salvando…' : 'Salvar configuração'}
          </button>
        </div>
      </header>

      <div className="ai-toolbar">
        <BrandTabs brands={brands} value={selectedBrand.id} onChange={changeBrand} ariaLabel="Selecionar marca do agente de IA" />
        <span className={`badge badge--${savedMode.tone} badge--lg`}>
          <Bot size={13} aria-hidden="true" />
          Em operação: {savedMode.label}
        </span>
      </div>

      {!canEdit ? (
        <ErrorState
          title="Configuração somente leitura"
          description="Seu perfil pode consultar como a IA da marca está configurada, mas apenas Super Admin e Gestor podem alterar modo, tom, prompt e regras."
        />
      ) : null}

      <div className="ai-layout">
        <form id="ai-config-form" className="ai-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <section
            className="card ai-section"
            style={brandAccentStyle(selectedBrand.theme.primary)}
            aria-labelledby="ai-mode-title"
          >
            <header className="ai-section__head">
              <div>
                <p className="kicker">Passo 01</p>
                <h2 className="ai-section__title" id="ai-mode-title">
                  Modo de operação
                </h2>
                <p className="ai-section__sub">Escolha o nível de autonomia da IA nesta marca.</p>
              </div>
            </header>

            <div className="ai-modes" role="radiogroup" aria-label="Modo de operação da IA">
              {(['AUTO', 'COPILOT', 'OFF'] as AiMode[]).map((mode) => {
                const Icon = MODE_ICONS[mode];
                const meta = AI_MODE_META[mode];
                const active = form.mode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`ai-mode-card ai-mode-card--${mode} ${active ? 'is-active' : ''}`.trim()}
                    onClick={() => updateField('mode', mode)}
                    disabled={saving || !canEdit}
                  >
                    <span className="ai-mode-card__top">
                      <span className="ai-mode-card__icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <span className={`ai-mode-card__check ${active ? 'is-on' : ''}`.trim()} aria-hidden="true">
                        {active ? <Check size={12} /> : null}
                      </span>
                    </span>
                    <strong className="ai-mode-card__name">{meta.label}</strong>
                    <span className="ai-mode-card__short">{meta.short}</span>
                    <span className="ai-mode-card__desc">{MODE_LONG[mode]}</span>
                  </button>
                );
              })}
            </div>

            {form.mode === 'OFF' ? (
              <p className="note-banner note-banner--warning ai-mode-warning">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>
                  Com a IA desligada, o botão de sugestão no chat retorna indisponível e nenhuma resposta automática é
                  gerada. O atendimento segue normalmente com o time.
                </span>
              </p>
            ) : form.mode === 'AUTO' ? (
              <p className="note-banner note-banner--warning ai-mode-warning">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>
                  No modo automático, a IA pode responder clientes sem revisão humana. Capriche na base de conhecimento e
                  nas regras de transferência antes de ativar em produção.
                </span>
              </p>
            ) : (
              <p className="note-banner note-banner--brand ai-mode-warning">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>
                  No modo copiloto, toda resposta gerada passa pela aprovação do atendente antes de ser enviada ao cliente.
                </span>
              </p>
            )}
          </section>

          <section className="card ai-section" aria-labelledby="ai-persona-title">
            <header className="ai-section__head">
              <div>
                <p className="kicker">Passo 02</p>
                <h2 className="ai-section__title" id="ai-persona-title">
                  Persona e conhecimento
                </h2>
                <p className="ai-section__sub">Quem a IA é, como fala e tudo o que ela precisa saber sobre a marca.</p>
              </div>
            </header>

            <div className="form-stack">
              <label className="field">
                <span className="field__label">Tom de voz</span>
                <input
                  className="input"
                  value={form.tone}
                  onChange={(event) => updateField('tone', event.target.value)}
                  placeholder="Ex.: Consultivo e direto"
                  maxLength={40}
                  list="ai-tone-options"
                  disabled={saving || !canEdit}
                  autoComplete="off"
                />
                <datalist id="ai-tone-options">
                  {TONES.map((tone) => (
                    <option key={tone} value={tone} />
                  ))}
                </datalist>
                <span className="field__hint">Aparece no prompt do sistema. Seja específico: “consultivo e direto” funciona melhor que “educado”.</span>
              </label>

              <label className="field">
                <span className="field__label">
                  Prompt do sistema
                  <span className="field__optional">
                    {form.systemPrompt.length}/6000
                  </span>
                </span>
                <textarea
                  className="textarea ai-textarea"
                  value={form.systemPrompt}
                  onChange={(event) => updateField('systemPrompt', event.target.value)}
                  placeholder="Ex.: Você é o copiloto comercial da marca. Ajude o time a qualificar o porte da operação, entender as dores e conduzir para uma demonstração."
                  maxLength={6000}
                  rows={5}
                  disabled={saving || !canEdit}
                />
                <span className="field__hint">Descreva o papel da IA, o público da marca e o objetivo de cada conversa.</span>
              </label>

              <label className="field">
                <span className="field__label">
                  Base de conhecimento
                  <span className="field__optional">
                    {form.knowledgeBase.length}/12000
                  </span>
                </span>
                <textarea
                  className="textarea ai-textarea ai-textarea--tall"
                  value={form.knowledgeBase}
                  onChange={(event) => updateField('knowledgeBase', event.target.value)}
                  placeholder={'Planos e preços, prazos, condições, políticas de troca, endereços, perguntas frequentes…'}
                  maxLength={12000}
                  rows={9}
                  disabled={saving || !canEdit}
                />
                <span className="field__hint">Produtos, preços, prazos, políticas e respostas frequentes. Quanto mais objetivo, menor a chance de a IA improvisar.</span>
              </label>
            </div>
          </section>

          <section className="card ai-section" aria-labelledby="ai-handoff-title">
            <header className="ai-section__head">
              <div>
                <p className="kicker">Passo 03</p>
                <h2 className="ai-section__title" id="ai-handoff-title">
                  Regras de transferência
                </h2>
                <p className="ai-section__sub">Quando a IA deve parar e chamar uma pessoa do time.</p>
              </div>
            </header>

            <label className="field">
              <span className="field__label">
                Encaminhar para humano quando…
                <span className="field__optional">
                  {form.handoffRules.length}/4000
                </span>
              </span>
              <textarea
                className="textarea ai-textarea"
                value={form.handoffRules}
                onChange={(event) => updateField('handoffRules', event.target.value)}
                placeholder="Ex.: O cliente pedir proposta formal, negociar desconto acima de 15% ou relatar insatisfação com o atendimento."
                maxLength={4000}
                rows={5}
                disabled={saving || !canEdit}
              />
              <span className="field__hint">Liste situações objetivas: pedido de humano, reclamação, negociação de preço, temas jurídicos ou fora do escopo.</span>
            </label>
            <p className="context-hint">
              Quando uma regra é acionada, a sugestão já vem sinalizada com <strong>“transferir para humano”</strong> no workspace do chat — o
              atendente decide se transfere e para quem.
            </p>
          </section>

          {formError ? (
            <p className="form-error" role="alert">
              {formError}
            </p>
          ) : null}

          <footer className={`ai-savebar ${dirty ? 'is-dirty' : ''}`.trim()}>
            <div className="ai-savebar__status">
              {dirty ? (
                <>
                  <span className="live-dot" aria-hidden="true" />
                  <span>
                    Alterações não salvas · novo modo: <strong>{formMode.label}</strong>
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>Configuração sincronizada com o servidor.</span>
                </>
              )}
            </div>
            <div className="ai-savebar__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={handleReset} disabled={!dirty || saving || !canEdit}>
                Descartar
              </button>
              <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty || saving || !canEdit}>
                {saving ? <Loader2 size={14} className="is-spinning" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
                {saving ? 'Salvando…' : 'Salvar configuração'}
              </button>
            </div>
          </footer>
        </form>

        <aside className="ai-side">
          <section className="card ai-side__card ai-side__card--hero" style={brandAccentStyle(selectedBrand.theme.primary)}>
            <div className="ai-side__agent">
              <span className="ai-side__agent-orb" aria-hidden="true">
                <BrainCircuit size={22} />
              </span>
              <div>
                <p className="kicker">Agente de {selectedBrand.name}</p>
                <h2 className="ai-side__agent-name">Copiloto {selectedBrand.name}</h2>
              </div>
            </div>
            <dl className="ai-side__facts">
              <div>
                <dt>Modo salvo</dt>
                <dd>
                  <span className={`badge badge--${savedMode.tone}`}>{savedMode.label}</span>
                </dd>
              </div>
              <div>
                <dt>Tom de voz</dt>
                <dd>{savedConfig.tone || 'Não definido'}</dd>
              </div>
              <div>
                <dt>Atualizada em</dt>
                <dd>{formatDateTime(selectedBrand.updatedAt)}</dd>
              </div>
            </dl>
            <p className="ai-side__mode-desc">{savedMode.description}</p>
          </section>

          <section className="card ai-side__card">
            <h3 className="ai-side__title">Como a sugestão é gerada</h3>
            <ol className="ai-flow">
              <li>
                <span className="ai-flow__num">1</span>
                <div>
                  <strong>Contexto da conversa</strong>
                  <p>Histórico recente, ficha do contato, etapa do funil e campos da marca entram no pedido.</p>
                </div>
              </li>
              <li>
                <span className="ai-flow__num">2</span>
                <div>
                  <strong>Provedor de IA ou playbook</strong>
                  <p>
                    Se houver provedor compatível com OpenAI configurado no servidor, ele gera a resposta. Sem provedor, o Orbe usa
                    um playbook local com base no seu prompt e na base de conhecimento.
                  </p>
                </div>
              </li>
              <li>
                <span className="ai-flow__num">3</span>
                <div>
                  <strong>Revisão humana</strong>
                  <p>No copiloto, a sugestão aparece no compositor para o atendente usar, editar ou descartar.</p>
                </div>
              </li>
            </ol>
          </section>

          <section className="card ai-side__card">
            <h3 className="ai-side__title">Boas práticas</h3>
            <ul className="ai-tips">
              <li>
                <Check size={13} aria-hidden="true" />
                Escreva regras de transferência com gatilhos claros e mensuráveis.
              </li>
              <li>
                <Check size={13} aria-hidden="true" />
                Atualize preços e prazos na base de conhecimento sempre que mudarem.
              </li>
              <li>
                <Check size={13} aria-hidden="true" />
                Comece em copiloto, acompanhe as sugestões e só depois avalie o modo automático.
              </li>
              <li>
                <Check size={13} aria-hidden="true" />
                Chaves de provedores de IA ficam apenas nas variáveis de ambiente do backend.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
