import type { Role } from '@/types';

export const isPartner = (role: Role | undefined | null): boolean => role === 'PARTNER';

export const canManageBrands = (role: Role | undefined | null): boolean => role === 'SUPER_ADMIN';

export const canManageTeam = (role: Role | undefined | null): boolean => role === 'SUPER_ADMIN';

export const canManageAi = (role: Role | undefined | null): boolean => role === 'SUPER_ADMIN' || role === 'MANAGER';

export const canManageChannels = (role: Role | undefined | null): boolean => role === 'SUPER_ADMIN';

export const canViewAudit = (role: Role | undefined | null): boolean => role === 'SUPER_ADMIN' || role === 'MANAGER';

export const canAccessInternal = (role: Role | undefined | null): boolean => !!role && role !== 'PARTNER';

export function homePathForRole(role: Role | undefined | null): string {
  return role === 'PARTNER' ? '/portal' : '/control-tower';
}
