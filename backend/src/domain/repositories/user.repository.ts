import type { TeamMember, User } from '../entities/identity';

export interface UserRepository {
  findAssignableForBrand(brandId: string): Promise<TeamMember[]>;
  findById(id: string): Promise<User | null>;
}
