import type { Brand } from '../../../domain/entities/brand';
import type { AccessContext } from '../../../domain/entities/identity';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';

export class ListBrandsUseCase {
  constructor(private readonly brandRepository: BrandRepository) {}

  async execute(ctx: AccessContext): Promise<Brand[]> {
    return this.brandRepository.listForUser(ctx.userId, ctx.role);
  }
}
