'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { TeamUserModal } from '@/components/team/team-user-modal';
import { RoleGate } from '@/components/layout/auth-guard';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/services/api';
import { teamService } from '@/services/team.service';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/labels';
import type { Role, TeamUser } from '@/types';

const ROLE_OPTIONS: Role[] = ['SUPER_ADMIN', 'MANAGER', 'SDR', 'AGENT', 'PARTNER'];

const ROLE_TONE: Record<Role, string> = {
  SUPER_ADMIN: 'accent',
  MANAGER: 'info',
  SDR: 'brand',
  AGENT: 'neutral',
  PARTNER: 'warning',
};

function TeamContent() {
  const { user: currentUser, brands } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<TeamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<TeamUser | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<TeamUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeamUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const loadUsers = useCallback(async (mode: 'initial' | 'manual' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'manual') setRefreshing(true);
    try {
      const list = await teamService.list();
      setUsers(list);
      setLoadError(null);
      if (mode === 'manual') toast.info('Equipe sincronizada', 'A lista foi atualizada com os dados do servidor.');
    } catch (error) {
      const message = getErrorMessage(error, 'Não foi possível carregar a equipe.');
      if (mode !== 'silent') {
        setLoadError(message);
        if (mode === 'manual') toast.error('Não foi possível atualizar a equipe', message);
      }
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'manual') setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadUsers('initial');
  }, [loadUsers]);

  const brandNameById = useMemo(() => new Map(brands.map((brand) => [brand.id, brand.name])), [brands]);

  const metrics = useMemo(() => {
    const active = users.filter((member) => member.isActive).length;
    const superAdmins = users.filter((member) => member.role === 'SUPER_ADMIN' && member.isActive).length;
    const managers = users.filter((member) => member.role === 'MANAGER').length;
    return { total: users.length, active, inactive: users.length - active, superAdmins, managers };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users.filter((member) => {
      if (roleFilter !== 'ALL' && member.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !member.isActive) return false;
      if (statusFilter === 'INACTIVE' && member.isActive) return false;
      if (!term) return true;
      const brandText = member.role === 'SUPER_ADMIN'
        ? 'todas as marcas'
        : member.brandIds.map((id) => brandNameById.get(id) ?? '').join(' ');
      return `${member.name} ${member.email} ${ROLE_LABEL[member.role]} ${brandText}`.toLowerCase().includes(term);
    });
  }, [users, search, roleFilter, statusFilter, brandNameById]);

  const hasFilters = search.trim() !== '' || roleFilter !== 'ALL' || statusFilter !== 'ALL';

  const clearFilters = () => {
    setSearch('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
  };

  const openCreate = () => {
    setEditingUser(null);
    setFormOpen(true);
  };

  const openEdit = (member: TeamUser) => {
    setEditingUser(member);
    setFormOpen(true);
  };

  const handleSaved = (saved: TeamUser, mode: 'created' | 'updated') => {
    setUsers((previous) => {
      if (mode === 'created') return [...previous, saved];
      return previous.map((item) => (item.id === saved.id ? saved : item));
    });
  };

  const applyActiveState = async (member: TeamUser, isActive: boolean) => {
    if (busyId) return;
    setBusyId(member.id);
    try {
      const updated = await teamService.update(member.id, { isActive });
      setUsers((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
      if (isActive) {
        toast.success('Usuário reativado', `${updated.name} voltou a ter acesso ao sistema.`);
      } else {
        toast.info('Usuário desativado', `${updated.name} não conseguirá mais entrar até ser reativado.`);
      }
      setDeactivateTarget(null);
    } catch (error) {
      toast.error('Não foi possível alterar o status do usuário', getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || removing) return;
    setRemoving(true);
    try {
      await teamService.remove(deleteTarget.id);
      setUsers((previous) => previous.filter((item) => item.id !== deleteTarget.id));
      toast.success('Usuário excluído', `${deleteTarget.name} foi removido da equipe.`);
      setDeleteTarget(null);
    } catch (error) {
      toast.error('Não foi possível excluir o usuário', getErrorMessage(error));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="page team-page">
      <header className="page-header">
        <div className="page-header__main">
          <p className="page-header__kicker">
            <ShieldCheck size={13} aria-hidden="true" />
            Administração
          </p>
          <h1 className="page-header__title">
            Pessoas certas, com o <em>acesso certo</em>.
          </h1>
          <p className="page-header__description">
            Crie e gerencie os acessos da equipe. Cada usuário tem um perfil com permissões próprias e só enxerga as marcas
            vinculadas — o isolamento é validado pelo servidor em cada requisição.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void loadUsers('manual')}
            disabled={refreshing || loading}
          >
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : undefined} aria-hidden="true" />
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </button>
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <UserPlus size={16} aria-hidden="true" />
            Novo usuário
          </button>
        </div>
      </header>

      <section className="kpi-strip kpi-strip--compact" aria-label="Resumo da equipe">
        <div className="kpi-card">
          <span className="kpi-card__icon">
            <Users size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Usuários cadastrados</p>
            <p className="kpi-card__value">{metrics.total}</p>
            <p className="kpi-card__hint">
              {metrics.active} ativos · {metrics.inactive} inativos
            </p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--info">
            <ShieldCheck size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Super Admins ativos</p>
            <p className="kpi-card__value">{metrics.superAdmins}</p>
            <p className="kpi-card__hint">Acesso global ao ecossistema</p>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__icon kpi-card__icon--success">
            <Pencil size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="kpi-card__label">Gestores</p>
            <p className="kpi-card__value">{metrics.managers}</p>
            <p className="kpi-card__hint">Configuram IA e acompanham auditoria</p>
          </div>
        </div>
      </section>

      <p className="note-banner note-banner--brand">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          <strong>Escopo de marcas:</strong> Super Admin acessa todas as marcas. Gestores, SDRs e atendentes precisam de ao
          menos uma marca vinculada; o Parceiro acessa somente o portal da marca vinculada. Alterações de perfil e marcas
          passam a valer imediatamente.
        </span>
      </p>

      <div className="contacts-toolbar team-toolbar">
        <div className="search-box contacts-toolbar__search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="input"
            placeholder="Buscar por nome, e-mail, perfil ou marca"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar usuários"
          />
        </div>
        <div className="team-toolbar__filters">
          <span className="select-wrap">
            <select
              className="select select--sm"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as Role | 'ALL')}
              aria-label="Filtrar por perfil"
            >
              <option value="ALL">Todos os perfis</option>
              {ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </span>
          <span className="select-wrap">
            <select
              className="select select--sm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              aria-label="Filtrar por status"
            >
              <option value="ALL">Todos os status</option>
              <option value="ACTIVE">Ativos</option>
              <option value="INACTIVE">Inativos</option>
            </select>
          </span>
          {hasFilters ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>
              Limpar filtros
            </button>
          ) : null}
        </div>
      </div>

      {loading && users.length === 0 ? (
        <div className="card contacts-state">
          <PageLoader label="Carregando equipe…" />
        </div>
      ) : loadError && users.length === 0 ? (
        <div className="card contacts-state">
          <ErrorState
            title="Não foi possível carregar a equipe"
            description={loadError}
            onRetry={() => void loadUsers('initial')}
          />
        </div>
      ) : users.length === 0 ? (
        <div className="card contacts-state">
          <EmptyState
            icon={Users}
            title="Nenhum usuário cadastrado"
            description="Crie o primeiro usuário para liberar o acesso da equipe ao sistema."
            action={
              <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
                <UserPlus size={14} aria-hidden="true" />
                Criar primeiro usuário
              </button>
            }
          />
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="card contacts-state">
          <EmptyState
            icon={Search}
            title="Nenhum usuário encontrado"
            description="Ajuste a busca ou limpe os filtros para ver toda a equipe."
            action={
              <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
                Limpar filtros
              </button>
            }
          />
        </div>
      ) : (
        <div className={`card contacts-table-card team-table-card ${refreshing ? 'is-refreshing' : ''}`.trim()}>
          <div className="contacts-table-scroll">
            <table className="contacts-table team-table">
              <thead>
                <tr>
                  <th scope="col">Usuário</th>
                  <th scope="col">Perfil</th>
                  <th scope="col">Marcas permitidas</th>
                  <th scope="col">Status</th>
                  <th scope="col">Desde</th>
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((member) => {
                  const isSelf = member.id === currentUser?.id;
                  const busy = busyId === member.id;
                  const memberBrands = member.role === 'SUPER_ADMIN'
                    ? []
                    : member.brandIds
                        .map((id) => brandNameById.get(id))
                        .filter((name): name is string => Boolean(name));
                  return (
                    <tr key={member.id} className={!member.isActive ? 'team-row--inactive' : undefined}>
                      <td>
                        <div className="contacts-table__contact">
                          <Avatar name={member.name} size="sm" tone={member.isActive ? 'brand' : 'neutral'} />
                          <div className="contacts-table__contact-text">
                            <span className="contacts-table__name">
                              {member.name}
                              {isSelf ? <span className="team-self-tag">Você</span> : null}
                            </span>
                            <span className="contacts-table__sub">{member.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge--${ROLE_TONE[member.role]}`}>{ROLE_LABEL[member.role]}</span>
                      </td>
                      <td>
                        {member.role === 'SUPER_ADMIN' ? (
                          <span className="team-brand-chip team-brand-chip--all">Todas as marcas</span>
                        ) : memberBrands.length > 0 ? (
                          <span className="team-brand-list">
                            {memberBrands.slice(0, 3).map((name) => (
                              <span key={name} className="team-brand-chip">
                                {name}
                              </span>
                            ))}
                            {memberBrands.length > 3 ? (
                              <span className="team-brand-chip team-brand-chip--more" title={memberBrands.join(', ')}>
                                +{memberBrands.length - 3}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="faint">Sem marcas</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge badge--${member.isActive ? 'success' : 'neutral'}`}>
                          <span className="badge__dot" aria-hidden="true" />
                          {member.isActive ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td>
                        <span className="contacts-table__time">{formatDateTime(member.createdAt)}</span>
                      </td>
                      <td>
                        <div className="team-row-actions">
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => openEdit(member)}
                            title="Editar usuário"
                          >
                            <Pencil size={13} aria-hidden="true" />
                            Editar
                          </button>
                          {member.isActive ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => setDeactivateTarget(member)}
                              disabled={busy || isSelf}
                              title={isSelf ? 'Você não pode desativar sua própria conta' : 'Desativar usuário'}
                            >
                              {busy ? (
                                <Loader2 size={13} className="is-spinning" aria-hidden="true" />
                              ) : (
                                <PowerOff size={13} aria-hidden="true" />
                              )}
                              Desativar
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => void applyActiveState(member, true)}
                              disabled={busy}
                              title="Reativar usuário"
                            >
                              {busy ? (
                                <Loader2 size={13} className="is-spinning" aria-hidden="true" />
                              ) : (
                                <Power size={13} aria-hidden="true" />
                              )}
                              Ativar
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn icon-btn--sm team-row-delete"
                            onClick={() => setDeleteTarget(member)}
                            disabled={busy || isSelf}
                            title={isSelf ? 'Você não pode excluir sua própria conta' : 'Excluir usuário'}
                            aria-label={`Excluir ${member.name}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="contacts-table-foot">
            <span>
              Exibindo <strong>{filteredUsers.length}</strong> de {users.length} usuários
            </span>
            <span className="contacts-table-foot__hint">Ações de perfil e marcas têm efeito imediato</span>
          </div>
        </div>
      )}

      <TeamUserModal
        open={formOpen}
        user={editingUser}
        currentUserId={currentUser?.id ?? ''}
        brands={brands}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <Modal
        open={Boolean(deactivateTarget)}
        onClose={() => {
          if (!busyId) setDeactivateTarget(null);
        }}
        title="Desativar usuário?"
        kicker="Confirmação"
        subtitle={deactivateTarget ? `“${deactivateTarget.name}” ficará sem acesso ao sistema.` : undefined}
        size="sm"
        locked={Boolean(busyId)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setDeactivateTarget(null)}
              disabled={Boolean(busyId)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                if (deactivateTarget) void applyActiveState(deactivateTarget, false);
              }}
              disabled={Boolean(busyId)}
            >
              {busyId ? (
                <Loader2 size={15} className="is-spinning" aria-hidden="true" />
              ) : (
                <PowerOff size={15} aria-hidden="true" />
              )}
              {busyId ? 'Desativando…' : 'Desativar usuário'}
            </button>
          </>
        }
      >
        <div className="team-confirm">
          <p className="context-hint">
            O usuário não conseguirá fazer login e as sessões abertas serão encerradas imediatamente. O histórico de
            conversas, leads, tarefas e auditoria é preservado.
          </p>
          <p className="context-hint">
            Você pode reativar o acesso a qualquer momento clicando em <strong>Ativar</strong> na lista da equipe.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!removing) setDeleteTarget(null);
        }}
        title="Excluir usuário?"
        kicker="Confirmação"
        subtitle={deleteTarget ? `“${deleteTarget.name}” será removido da equipe.` : undefined}
        size="sm"
        locked={removing}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={removing}
            >
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={() => void handleDelete()} disabled={removing}>
              {removing ? (
                <Loader2 size={15} className="is-spinning" aria-hidden="true" />
              ) : (
                <Trash2 size={15} aria-hidden="true" />
              )}
              {removing ? 'Excluindo…' : 'Excluir usuário'}
            </button>
          </>
        }
      >
        <div className="team-confirm">
          <p className="context-hint">
            O usuário sai da lista da equipe, perde o acesso imediatamente e não poderá mais entrar com este e-mail. O
            histórico de conversas, leads, tarefas e auditoria é preservado.
          </p>
          <p className="context-hint">Esta ação não pode ser desfeita. Se precisar apenas bloquear temporariamente, use Desativar.</p>
        </div>
      </Modal>
    </div>
  );
}

export default function TeamPage() {
  return (
    <RoleGate
      allowed={['SUPER_ADMIN']}
      title="Gestão da equipe"
      description="Somente Super Admins podem criar, editar, desativar ou excluir usuários e definir suas permissões. Fale com o administrador da sua conta se precisar de acesso."
    >
      <TeamContent />
    </RoleGate>
  );
}
