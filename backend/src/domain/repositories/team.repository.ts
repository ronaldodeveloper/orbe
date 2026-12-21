import type { Role, User } from '../entities/identity';

export interface CreateTeamUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  brandIds: string[];
}

export interface UpdateTeamUserInput {
  name?: string;
  email?: string;
  passwordHash?: string;
  role?: Role;
  isActive?: boolean;
  brandIds?: string[];
}

export interface TeamRepository {
  listAll(): Promise<User[]>;
  findById(id: string): Promise<User | null>;
  emailExists(email: string, excludeId?: string): Promise<boolean>;
  countActiveSuperAdmins(excludeId: string): Promise<number>;
  existingBrandIds(brandIds: string[]): Promise<string[]>;
  create(input: CreateTeamUserInput): Promise<User>;
  update(id: string, input: UpdateTeamUserInput): Promise<User | null>;
  softDelete(id: string): Promise<boolean>;
}
