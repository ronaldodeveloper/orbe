export type Role = 'SUPER_ADMIN' | 'MANAGER' | 'SDR' | 'AGENT' | 'PARTNER';

export const ROLES: Role[] = ['SUPER_ADMIN', 'MANAGER', 'SDR', 'AGENT', 'PARTNER'];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  isActive: boolean;
  brandIds: string[];
  createdAt: Date;
}

export interface AuthUser extends User {
  passwordHash: string;
}

export interface AccessContext {
  userId: string;
  name: string;
  email: string;
  role: Role;
  brandIds: string[];
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
}
