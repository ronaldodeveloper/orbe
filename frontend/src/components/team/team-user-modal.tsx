'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Loader2, Plus, Save, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/services/api';
import { teamService, type UpdateTeamUserInput } from '@/services/team.service';
import { ROLE_DESCRIPTION, ROLE_LABEL } from '@/lib/labels';
import type { Brand, Role, TeamUser } from '@/types';

interface TeamUserModalProps {
  open: boolean;
  /** Usuário em edição; null para cadastrar um novo. */
  user: TeamUser | null;
  currentUserId: string;
  brands: Brand[];
  onClose: () => void;
  onSaved: (user: TeamUser, mode: 'created' | 'updated') => void;
}

const ROLE_OPTIONS: Role[] = ['SUPER_ADMIN', 'MANAGER', 'SDR', 'AGENT', 'PARTNER'];

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const values = new Uint32Array(10);
  crypto.getRandomValues(values);
  let output = 'Orbe@';
  for (const value of values) output += chars[value % chars.length];
  return output;
}

export function TeamUserModal({ open, user, currentUserId, brands, onClose, onSaved }: TeamUserModalProps) {
  const toast = useToast();
  const editing = Boolean(user);
  const isSelf = Boolean(user && user.id === currentUserId);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('SDR');
  const [selectedBrandIds, setSelectedBrandIds] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revealPassword, setRevealPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setRole(user?.role ?? 'SDR');
    setSelectedBrandIds(
      user && user.role !== 'SUPER_ADMIN'
        ? user.brandIds.filter((brandId) => brands.some((brand) => brand.id === brandId))
        : [],
    );
    setPassword('');
    setConfirmPassword('');
    setRevealPassword(false);
    setIsActive(user?.isActive ?? true);
    setFormError(null);
    setSubmitting(false);
  }, [open, user?.id]);

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    if (nextRole === 'SUPER_ADMIN') {
      setSelectedBrandIds([]);
    } else if (nextRole === 'PARTNER') {
      setSelectedBrandIds((previous) => previous.slice(0, 1));
    }
    if (formError) setFormError(null);
  };

  const toggleBrand = (brandId: string) => {
    if (formError) setFormError(null);
    if (role === 'PARTNER') {
      setSelectedBrandIds([brandId]);
      return;
    }
    setSelectedBrandIds((previous) =>
      previous.includes(brandId) ? previous.filter((id) => id !== brandId) : [...previous, brandId],
    );
  };

  const handleGeneratePassword = () => {
    const generated = generatePassword();
    setPassword(generated);
    setConfirmPassword(generated);
    setRevealPassword(true);
    if (formError) setFormError(null);
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      toast.info('Senha copiada', 'Compartilhe por um canal seguro.');
    } catch {
      toast.error('Não foi possível copiar', 'Selecione a senha manualmente.');
    }
  };

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (submitting) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setFormError('O nome precisa de ao menos 2 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Informe um e-mail válido.');
      return;
    }

    if (role !== 'SUPER_ADMIN') {
      if (role === 'PARTNER' && selectedBrandIds.length !== 1) {
        setFormError('O perfil Parceiro precisa estar vinculado a exatamente uma marca.');
        return;
      }
      if (role !== 'PARTNER' && selectedBrandIds.length === 0) {
        setFormError('Selecione ao menos uma marca para este usuário.');
        return;
      }
    }

    const wantsPasswordChange = password.length > 0 || confirmPassword.length > 0;
    if (!editing && !password) {
      setFormError('Defina uma senha inicial para o usuário.');
      return;
    }
    if (wantsPasswordChange) {
      if (password.length < 8) {
        setFormError('A senha precisa de ao menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('As senhas informadas não coincidem.');
        return;
      }
    }

    const brandIds = role === 'SUPER_ADMIN' ? [] : selectedBrandIds;

    setSubmitting(true);
    setFormError(null);
    try {
      if (user) {
        const payload: UpdateTeamUserInput = {
          name: trimmedName,
          email: trimmedEmail,
          role,
          isActive,
          brandIds,
        };
        if (wantsPasswordChange) payload.password = password;

        const updated = await teamService.update(user.id, payload);
        onSaved(updated, 'updated');
        toast.success(
          'Usuário atualizado',
          wantsPasswordChange
            ? `${updated.name} · dados salvos e senha redefinida.`
            : `${updated.name} · dados e permissões salvos.`,
        );
      } else {
        const created = await teamService.create({
          name: trimmedName,
          email: trimmedEmail,
          password,
          role,
          brandIds,
        });
        onSaved(created, 'created');
        toast.success('Usuário criado', `${created.name} já pode acessar o sistema com a senha definida.`);
      }
      onClose();
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(editing ? 'Não foi possível atualizar o usuário' : 'Não foi possível criar o usuário', message);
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
      title={editing ? `Editar ${user?.name ?? 'usuário'}` : 'Novo usuário'}
      kicker={editing ? 'Equipe & permissões' : 'Novo acesso'}
      subtitle={
        editing
          ? 'Ajuste dados, perfil, marcas e status. Alterações de perfil e marcas valem imediatamente.'
          : 'Crie o acesso definindo o perfil, as marcas permitidas e uma senha inicial.'
      }
      size="lg"
      locked={submitting}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={submitting}>
            Cancelar
          </button>
          <button type="submit" form="team-user-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? (
              <Loader2 size={15} className="is-spinning" aria-hidden="true" />
            ) : editing ? (
              <Save size={15} aria-hidden="true" />
            ) : (
              <Plus size={15} aria-hidden="true" />
            )}
            {submitting ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar usuário'}
          </button>
        </>
      }
    >
      <form id="team-user-form" className="form-stack team-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <section className="team-form__section" aria-label="Dados do usuário">
          <h3 className="team-form__section-title">Dados de acesso</h3>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Nome completo</span>
              <input
                className="input"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ex.: Ana Souza"
                maxLength={80}
                autoComplete="off"
                autoFocus
              />
            </label>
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
                placeholder="ana@empresa.com"
                maxLength={160}
                autoComplete="off"
              />
            </label>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">
                Perfil de acesso {isSelf ? <span className="field__optional">não editável para você</span> : null}
              </span>
              <span className="select-wrap">
                <select
                  className="select"
                  value={role}
                  onChange={(event) => handleRoleChange(event.target.value as Role)}
                  disabled={isSelf || submitting}
                >
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {ROLE_LABEL[option]}
                    </option>
                  ))}
                </select>
              </span>
              <span className="field__hint">{ROLE_DESCRIPTION[role]}</span>
            </label>

            <div className="field team-form__role-note">
              <span className="field__label">Resumo do perfil</span>
              <div className="team-role-summary">
                <ShieldCheck size={16} aria-hidden="true" />
                <div>
                  <strong>{ROLE_LABEL[role]}</strong>
                  <span>{role === 'SUPER_ADMIN' ? 'Acesso global a todas as marcas.' : 'Acesso restrito às marcas selecionadas.'}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="team-form__section" aria-label="Marcas permitidas">
          <div className="team-form__section-head">
            <div>
              <h3 className="team-form__section-title">Marcas permitidas</h3>
              <p className="field__hint">
                {role === 'SUPER_ADMIN'
                  ? 'Super Admin enxerga automaticamente todas as marcas, inclusive as criadas depois.'
                  : role === 'PARTNER'
                    ? 'O perfil Parceiro acessa o portal de exatamente uma marca.'
                    : 'Selecione uma ou mais marcas que este usuário poderá operar.'}
              </p>
            </div>
          </div>

          {role === 'SUPER_ADMIN' ? (
            <div className="team-global-access">
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>Acesso global</strong>
                <span>Todas as marcas atuais e futuras ficam disponíveis para este perfil.</span>
              </div>
            </div>
          ) : brands.length === 0 ? (
            <div className="team-form__empty-brands">
              Nenhuma marca cadastrada. Crie uma marca em <strong>Marcas &amp; Theming</strong> antes de vincular usuários.
            </div>
          ) : (
            <div className="team-brand-picker" role="group" aria-label="Selecionar marcas permitidas">
              {brands.map((brand) => {
                const selected = selectedBrandIds.includes(brand.id);
                return (
                  <button
                    key={brand.id}
                    type="button"
                    className={`team-brand-option ${selected ? 'is-selected' : ''}`.trim()}
                    onClick={() => toggleBrand(brand.id)}
                    aria-pressed={selected}
                    disabled={submitting}
                  >
                    <span className="team-brand-option__check" aria-hidden="true">
                      {selected ? <Check size={12} /> : null}
                    </span>
                    <span className="team-brand-option__dot" style={{ background: brand.theme.primary }} aria-hidden="true" />
                    <span className="team-brand-option__text">
                      <strong>{brand.name}</strong>
                      <small>/{brand.slug}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="team-form__section" aria-label={editing ? 'Redefinir senha' : 'Senha inicial'}>
          <div className="team-form__section-head">
            <div>
              <h3 className="team-form__section-title">
                {editing ? 'Redefinir senha' : 'Senha inicial'}
                {editing ? <span className="field__optional">opcional</span> : null}
              </h3>
              <p className="field__hint">
                {editing
                  ? 'Deixe os campos em branco para manter a senha atual. Ao redefinir, as sessões abertas são encerradas.'
                  : 'Mínimo de 8 caracteres. O usuário poderá usar esta senha para entrar no sistema.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleGeneratePassword}
              disabled={submitting}
            >
              <KeyRound size={14} aria-hidden="true" />
              Gerar senha
            </button>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Senha</span>
              <input
                className="input"
                type={revealPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={editing ? 'Nova senha (opcional)' : 'Mínimo 8 caracteres'}
                maxLength={200}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span className="field__label">Confirmar senha</span>
              <input
                className="input"
                type={revealPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Repita a senha"
                maxLength={200}
                autoComplete="new-password"
              />
            </label>
          </div>

          <div className="team-password-actions">
            <label className="team-password-reveal">
              <input
                type="checkbox"
                checked={revealPassword}
                onChange={(event) => setRevealPassword(event.target.checked)}
              />
              <span>Mostrar senha</span>
            </label>
            {password ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void handleCopyPassword()}>
                <Copy size={13} aria-hidden="true" />
                Copiar senha
              </button>
            ) : null}
          </div>
        </section>

        {editing ? (
          <div className="brand-form__status-row">
            <div>
              <strong>Usuário ativo</strong>
              <p className="field__hint">
                {isSelf
                  ? 'Você não pode desativar sua própria conta.'
                  : 'Usuários desativados não conseguem entrar no sistema e têm as sessões encerradas.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Usuário ativo"
              className={`switch ${isActive ? 'is-on' : ''}`.trim()}
              onClick={() => {
                setIsActive((value) => !value);
                if (formError) setFormError(null);
              }}
              disabled={isSelf || submitting}
            />
          </div>
        ) : null}

        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
