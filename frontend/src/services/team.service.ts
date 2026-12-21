import type { Role, TeamUser } from '@/types';
import { apiFetch } from './api';

export interface CreateTeamUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
  brandIds?: string[];
  isActive?: boolean;
}

export interface UpdateTeamUserInput {
  name?: string;
  email?: string;
  password?: string;
  role?: Role;
  brandIds?: string[];
  isActive?: boolean;
}

export const teamService = {
  async list(): Promise<TeamUser[]> {
    const payload = await apiFetch<{ users: TeamUser[] }>('/team');
    return payload.users;
  },

  async create(input: CreateTeamUserInput): Promise<TeamUser> {
    const payload = await apiFetch<{ user: TeamUser }>('/team', { method: 'POST', body: input });
    return payload.user;
  },

  async update(id: string, input: UpdateTeamUserInput): Promise<TeamUser> {
    const payload = await apiFetch<{ user: TeamUser }>(`/team/${id}`, { method: 'PATCH', body: input });
    return payload.user;
  },

  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/team/${id}`, { method: 'DELETE' });
  },
};
