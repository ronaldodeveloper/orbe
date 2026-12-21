'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  Eye,
  EyeOff,
  KanbanSquare,
  Lock,
  Mail,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { OrbitalMark } from '@/components/ui/orbital-mark';
import { useAuth } from '@/hooks/use-auth';
import { getErrorMessage } from '@/services/api';
import { homePathForRole } from '@/lib/permissions';
import type { Role } from '@/types';

const DEMO_PASSWORD = 'Orbe@2026';

interface DemoProfile {
  role: Role;
  roleLabel: string;
  name: string;
  email: string;
  hint: string;
  color: string;
}

const DEMO_PROFILES: DemoProfile[] = [
  { role: 'SUPER_ADMIN', roleLabel: 'Super Admin', name: 'Marina Costa', email: 'admin@orbe.crm', hint: 'Tudo: marcas, canais, IA e auditoria', color: '#F2C879' },
  { role: 'MANAGER', roleLabel: 'Gestora', name: 'Rafael Lima', email: 'gestor@orbe.crm', hint: 'Gestão das 4 marcas e relatórios', color: '#A78BFA' },
  { role: 'SDR', roleLabel: 'SDR', name: 'Júlia Nunes', email: 'sdr@orbe.crm', hint: 'Pré-vendas e qualificação', color: '#34D399' },
  { role: 'AGENT', roleLabel: 'Atendente', name: 'Lucas Prado', email: 'atendente@orbe.crm', hint: 'Atendimento e ficha do cliente', color: '#38BDF8' },
  { role: 'PARTNER', roleLabel: 'Parceiro', name: 'Carlos Mendes', email: 'parceiro@orbe.crm', hint: 'Portal da Imobiliária', color: '#818CF8' },
];

const HERO_BRANDS = [
  { name: 'Cefas', segment: 'Gestão financeira', color: '#10B981', className: 'is-tl' },
  { name: 'Imobiliária', segment: 'Jornada do imóvel', color: '#6366F1', className: 'is-tr' },
  { name: 'Zen Seguros', segment: 'Cotações e apólices', color: '#0EA5E9', className: 'is-bl' },
  { name: '21 Go', segment: 'Vendas no WhatsApp', color: '#F97316', className: 'is-br' },
];

export default function LoginPage() {
  const router = useRouter();
  const { status, user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState<string | null>(null);

  // Lê o destino pós-login da query string sem exigir Suspense/CSR bailout.
  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) setNextPath(next);
  }, []);

  // Usuário já autenticado não precisa ver o login.
  useEffect(() => {
    if (status !== 'authenticated' || !user) return;
    const partner = user.role === 'PARTNER';
    const safeNext = nextPath && (partner ? nextPath.startsWith('/portal') : !nextPath.startsWith('/portal')) ? nextPath : null;
    router.replace(safeNext ?? homePathForRole(user.role));
  }, [status, user, nextPath, router]);

  const pickDemo = (profile: DemoProfile) => {
    setEmail(profile.email);
    setPassword(DEMO_PASSWORD);
    setSelectedDemo(profile.email);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha para entrar.');
      return;
    }
    setSubmitting(true);
    try {
      const logged = await login(email.trim().toLowerCase(), password);
      const partner = logged.role === 'PARTNER';
      const safeNext = nextPath && (partner ? nextPath.startsWith('/portal') : !nextPath.startsWith('/portal')) ? nextPath : null;
      router.replace(safeNext ?? homePathForRole(logged.role));
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível entrar. Confira suas credenciais.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-hero" aria-label="Sobre o Orbe">
        <div className="login-hero__grid" aria-hidden="true" />
        <div className="login-hero__aurora" aria-hidden="true" />

        <div className="login-hero__top">
          <div className="login-hero__logo">
            <span className="login-hero__logo-mark">
              <OrbitalMark size={34} />
            </span>
            <span className="login-hero__wordmark">orbe</span>
            <span className="login-hero__logo-tag">CRM &amp; SDR multi-marca</span>
          </div>
          <span className="login-hero__edition mono">OPERAÇÃO · 2026</span>
        </div>

        <div className="login-hero__body">
          <div className="login-hero__copy">
            <p className="login-hero__kicker">
              <Sparkles size={13} aria-hidden="true" />
              Quatro marcas, uma só órbita
            </p>
            <h1 className="login-hero__title display">
              Toda a sua operação
              <br />
              em <em>órbita</em>.
            </h1>
            <p className="login-hero__lead">
              Conversas de WhatsApp, funis de venda e um copiloto de IA para cada marca — separados por cor, conectados em
              um único painel em tempo real.
            </p>
            <ul className="login-hero__features">
              <li>
                <MessageSquareText size={15} aria-hidden="true" />
                Torre de Controle em 4 colunas ao vivo
              </li>
              <li>
                <Bot size={15} aria-hidden="true" />
                IA isolada por marca, com handoff humano
              </li>
              <li>
                <KanbanSquare size={15} aria-hidden="true" />
                Funis, follow-ups e relatórios consolidados
              </li>
            </ul>
          </div>

          <div className="login-orbit" aria-hidden="true">
            <div className="login-orbit__ring login-orbit__ring--one" />
            <div className="login-orbit__ring login-orbit__ring--two" />
            <div className="login-orbit__ring login-orbit__ring--three" />
            <div className="login-orbit__core">
              <OrbitalMark size={52} />
            </div>
            {HERO_BRANDS.map((brand) => (
              <div
                key={brand.name}
                className={`login-orbit__brand ${brand.className}`}
                style={{ ['--sat' as string]: brand.color }}
              >
                <span className="login-orbit__brand-dot" />
                <span className="login-orbit__brand-text">
                  <strong>{brand.name}</strong>
                  <small>{brand.segment}</small>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="login-hero__footer">
          <div className="login-hero__stat">
            <strong className="display">4</strong>
            <span>marcas em um só lugar</span>
          </div>
          <div className="login-hero__stat">
            <strong className="display">7</strong>
            <span>canais de WhatsApp</span>
          </div>
          <div className="login-hero__stat">
            <strong className="display">24/7</strong>
            <span>triagem com IA</span>
          </div>
          <div className="login-hero__footer-mark">
            <BarChart3 size={14} aria-hidden="true" />
            <span>Tempo real via WebSockets</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-panel__inner">
          <div className="login-panel__mobile-logo">
            <span className="login-hero__logo-mark">
              <OrbitalMark size={30} />
            </span>
            <span className="login-hero__wordmark">orbe</span>
          </div>

          <header className="login-panel__header">
            <p className="kicker">
              <Lock size={12} aria-hidden="true" />
              Acesso seguro
            </p>
            <h2 className="login-panel__title display">
              Entre no seu <em>espaço</em>.
            </h2>
            <p className="login-panel__subtitle">Use suas credenciais para abrir a operação da sua marca.</p>
          </header>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span className="field__label">E-mail corporativo</span>
              <span className="input-icon">
                <Mail size={16} aria-hidden="true" />
                <input
                  type="email"
                  className="input"
                  placeholder="voce@empresa.com.br"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSelectedDemo(null);
                  }}
                  autoComplete="email"
                  inputMode="email"
                  autoFocus
                  disabled={submitting}
                />
              </span>
            </label>

            <label className="field">
              <span className="field__label">
                Senha
                <span className="field__optional">mínimo de 6 caracteres</span>
              </span>
              <span className="login-form__password">
                <span className="input-icon">
                  <Lock size={16} aria-hidden="true" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    placeholder="Sua senha"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setSelectedDemo(null);
                    }}
                    autoComplete="current-password"
                    disabled={submitting}
                  />
                </span>
                <button
                  type="button"
                  className="icon-btn login-form__eye"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {error ? (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" className="btn btn--gold btn--lg btn--block login-form__submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner spinner--sm" style={{ borderTopColor: '#201503', borderColor: 'rgba(32,21,3,.25)' }} aria-hidden="true" />
                  Entrando…
                </>
              ) : (
                <>
                  Entrar na operação
                  <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="login-demo">
            <div className="login-demo__head">
              <p className="kicker">Perfis de demonstração</p>
              <span className="login-demo__pwd">
                Senha de todos <code className="mono">Orbe@2026</code>
              </span>
            </div>
            <div className="login-demo__grid">
              {DEMO_PROFILES.map((profile) => {
                const active = selectedDemo === profile.email || (email === profile.email && password === DEMO_PASSWORD);
                return (
                  <button
                    key={profile.email}
                    type="button"
                    className={`demo-profile ${active ? 'is-active' : ''}`.trim()}
                    onClick={() => pickDemo(profile)}
                    disabled={submitting}
                    title={`Usar as credenciais de ${profile.name} (${profile.roleLabel})`}
                  >
                    <span className="demo-profile__badge" style={{ ['--dot' as string]: profile.color }}>
                      <span className="demo-profile__dot" aria-hidden="true" />
                      {profile.roleLabel}
                    </span>
                    <span className="demo-profile__name">{profile.name}</span>
                    <span className="demo-profile__email mono">{profile.email}</span>
                    <span className="demo-profile__hint">{profile.hint}</span>
                  </button>
                );
              })}
            </div>
            <p className="login-demo__note">
              <ShieldCheck size={13} aria-hidden="true" />
              Clique em um perfil para preencher o formulário. Cada papel enxerga apenas o que lhe é permitido.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
